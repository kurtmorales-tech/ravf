import type { Effect } from 'effect'

export const ConnectionState = {
  Disconnected: 'disconnected', Pending: 'pending', Connected: 'connected', Error: 'error',
} as const
export type ConnectionState = typeof ConnectionState[keyof typeof ConnectionState]
export const RailPhase = {
  Accepted: 'accepted', Observed: 'observed', Queued: 'queued', PendingApproval: 'pending-approval',
  Broadcast: 'broadcast', Confirmed: 'confirmed', Finalized: 'finalized', Authorized: 'authorized',
  Settled: 'settled', Failed: 'failed', Expired: 'expired', Released: 'released', Reversed: 'reversed',
} as const
export type RailPhase = typeof RailPhase[keyof typeof RailPhase]
export type Environment = 'sandbox' | 'production'
export type Asset = 'USD_FIAT' | 'USDC_SOL'
export type Money<A extends Asset = Asset> = { asset: A; /** Positive integer cents (USD) or micro-USDC. */ units: `${bigint}` }
export type ReadContext = { environment: Environment; tenantId: string; correlationId: string }
export type MutationContext = ReadContext & {
  /** One stable key per tenant, environment, operation and business intent. Reuse it for retries, not new intents. */
  idempotencyKey: string;
}
export type ProviderError = {
  code: 'invalid-input' | 'disconnected' | 'unavailable' | 'conflict' | 'rejected' | 'unverified-event' | 'audit-unavailable' | 'outcome-unknown';
  /** Sanitized, operator-safe message; never include raw provider payloads or identifiers that contain secrets. */
  message: string;
  retry: 'never' | 'safe' | 'reconcile-first';
  retryAfterMs?: number;
}
export type ProviderEffect<T> = Effect.Effect<T, ProviderError>
export type ProbeResult = {
  connection: ConnectionState; availability: 'healthy' | 'degraded' | 'unavailable';
  dependencies: readonly { name: string; availability: 'healthy' | 'degraded' | 'unavailable' }[];
}
export type HealthCheck = ProbeResult & { provider: string; environment: Environment; checkedAt: string }
export type Snapshot<P extends RailPhase = RailPhase> = {
  resourceId: string; phase: P; occurredAt: string; providerReference?: string;
}
export type VerifiedEvent<S extends Snapshot = Snapshot> = S & { id: string; type: string; sequence?: string }
export type RawPayload = { readonly body: Uint8Array; readonly contentType: string }
export type IncomingEvent = {
  payload: RawPayload;
  /** Transport verification only. Headers must never be persisted in the audit store. */
  headers: Readonly<Record<string, string>>;
}
export type AuditRecord = ReadContext & {
  provider: string; attemptId: string; recordedAt: string;
} & (
  | { stage: 'request' | 'response'; operation: string; idempotencyKey: string; payload: RawPayload }
  | { stage: 'unknown'; operation: string; idempotencyKey: string; payload?: never }
  | { stage: 'webhook'; externalEventId: string; payload: RawPayload }
)
export interface AuditStore {
  /** Resolve only after an append is durable. Encrypt and access-control exact permitted bytes. Do not index bodies or send them to app logs. Reject payloads containing auth secrets or prohibited card data. */
  append(record: AuditRecord): ProviderEffect<void>
}
export type Operation = { input: unknown; output: unknown }
export type OperationMap<M> = { [K in keyof M]: Operation }
export type MutationEvidence<T> = { status: 'found'; result: T } | { status: 'not-found' } | { status: 'indeterminate' }
export interface Provider<Mutations extends OperationMap<Mutations>, Reads extends OperationMap<Reads> = Record<never, never>, Event extends VerifiedEvent = VerifiedEvent> {
  health(context: ReadContext): ProviderEffect<HealthCheck>
  /** A duplicate key with changed inputs must conflict. A retry must reconcile or use the same provider-side key. */
  execute<K extends keyof Mutations & string>(operation: K, input: Mutations[K]['input'], context: MutationContext): ProviderEffect<Mutations[K]['output']>
  /** Lookup by original intent when there is no trustworthy provider reference yet. Never resubmits. */
  reconcile<K extends keyof Mutations & string>(operation: K, context: MutationContext): ProviderEffect<MutationEvidence<Mutations[K]['output']>>
  inspect<K extends keyof Reads & string>(operation: K, input: Reads[K]['input'], context: ReadContext): ProviderEffect<Reads[K]['output']>
  /** Authenticate exact bytes, bind the event to the tenant, and archive it before returning. Never posts to the ledger. */
  ingest(event: IncomingEvent, context: ReadContext): ProviderEffect<Event>
}

type Call<I, O> = { input: I; output: O }
type Lookup = { resourceId: string }
type Scan = { cursor?: string; limit: number }
type Page<T> = { items: readonly T[]; nextCursor?: string }
type Fiat = Money<'USD_FIAT'>
type USDC = Money<'USDC_SOL'>
type Acceptance = Snapshot<'accepted' | 'queued'>
export type BankRail = 'ach' | 'wire' | 'rtp'
export type BankTransfer = Snapshot<'accepted' | 'queued' | 'observed' | 'settled' | 'failed' | 'reversed'> & {
  rail: BankRail; direction: 'incoming' | 'outgoing'; amount: Fiat; nextWindowAt?: string; returnCode?: string;
}
export type VirtualAccount = { id: string; status: 'pending' | 'open' | 'closed'; maskedAccount?: string }
export type BankMutations = {
  openVirtualAccount: Call<{ businessRef: string }, VirtualAccount>;
  submitPayout: Call<{ rail: BankRail; fboAccountRef: string; beneficiaryRef: string; amount: Fiat }, Acceptance>;
}
export type BankReads = {
  virtualAccount: Call<Lookup, VirtualAccount>;
  transfer: Call<Lookup, BankTransfer>;
  listTransfers: Call<Scan & { fboAccountRef: string }, Page<BankTransfer>>;
  railWindow: Call<{ rail: BankRail }, { status: 'open' | 'closed'; cutoffAt?: string; nextWindowAt?: string }>;
  fboBalance: Call<{ fboAccountRef: string }, { available: Fiat; observedAt: string }>;
}
export type BankEvent = VerifiedEvent<BankTransfer>
export interface BankProvider extends Provider<BankMutations, BankReads, BankEvent> {}

export type SolanaNetwork = 'devnet' | 'mainnet-beta'
export type SolanaTransfer = Snapshot<'observed' | 'pending-approval' | 'broadcast' | 'confirmed' | 'finalized' | 'failed' | 'expired'> & {
  kind: 'deposit' | 'sweep' | 'payout'; network: SolanaNetwork; mint: string; amount: USDC;
  signature?: string; slot?: `${bigint}`; lastValidBlockHeight?: `${bigint}`; depositRef?: string;
}
export type SolanaMutations = {
  allocateDepositAddress: Call<{ vaultRef: string; network: SolanaNetwork }, { resourceId: string; address: string; mint: string; network: SolanaNetwork }>;
  sweepDeposit: Call<{ depositRef: string; vaultRef: string; network: SolanaNetwork; amount: USDC }, Snapshot<'accepted' | 'pending-approval'>>;
  submitTransfer: Call<{ vaultRef: string; destination: string; network: SolanaNetwork; amount: USDC }, Snapshot<'accepted' | 'pending-approval'>>;
}
export type SolanaReads = {
  deposit: Call<Lookup, SolanaTransfer & { kind: 'deposit' }>;
  listDeposits: Call<Scan & { vaultRef: string; network: SolanaNetwork }, Page<SolanaTransfer & { kind: 'deposit' }>>;
  transfer: Call<Lookup, SolanaTransfer>;
  vaultBalance: Call<{ vaultRef: string; network: SolanaNetwork }, { amount: USDC; slot: `${bigint}`; commitment: 'finalized' }>;
}
export type SolanaEvent = VerifiedEvent<SolanaTransfer>
export interface SolanaTreasuryProvider extends Provider<SolanaMutations, SolanaReads, SolanaEvent> {}

export type ConversionQuote = { id: string; input: USDC; proceeds: Fiat; fees: Fiat; expiresAt: string }
export type Conversion = Snapshot<'accepted' | 'queued' | 'observed' | 'settled' | 'expired' | 'failed' | 'reversed'> & {
  sourceSignature?: string; bankSettlementRef?: string; quoteId: string; amount: USDC; proceeds?: Fiat;
  /** A bridge reference is evidence to match against the bank's settled FBO credit, not spendable USD. */
}
export type BridgeMutations = {
  createQuote: Call<{ amount: USDC; destinationFboRef: string }, ConversionQuote>;
  submitOffRamp: Call<{ quoteId: string; custodyVaultRef: string; destinationFboRef: string }, Acceptance>;
}
export type BridgeReads = { conversion: Call<Lookup, Conversion>; quote: Call<Lookup, ConversionQuote> }
export type BridgeEvent = VerifiedEvent<Conversion>
export interface LiquidityBridge extends Provider<BridgeMutations, BridgeReads, BridgeEvent> {}

export type IssuedCard = { id: string; form: 'virtual' | 'physical'; status: 'pending' | 'active' | 'frozen' | 'closed'; last4?: string }
export type CardAuthorization = Snapshot<'accepted' | 'authorized' | 'released' | 'settled' | 'failed' | 'reversed'> & { amount: Fiat; holdRef?: string }
export type CardMutations = {
  issueCard: Call<{ cardholderRef: string; form: IssuedCard['form'] }, IssuedCard>;
  setCardStatus: Call<{ cardRef: string; status: 'active' | 'frozen' | 'closed' }, IssuedCard>;
  decideAuthorization: Call<{ authorizationRef: string; decision: 'approve'; holdRef: string; amount: Fiat } | { authorizationRef: string; decision: 'decline' }, CardAuthorization>;
  capture: Call<{ authorizationRef: string; amount: Fiat }, Acceptance>;
  releaseAuthorization: Call<{ authorizationRef: string }, Acceptance>;
}
export type CardReads = {
  card: Call<Lookup, IssuedCard>;
  authorization: Call<Lookup, CardAuthorization>;
}
export type CardEvent = VerifiedEvent<
  (CardAuthorization & { kind: 'authorization' | 'capture' | 'release' | 'reversal' }) |
  (Snapshot & { kind: 'card'; card: IssuedCard })
>
export interface CardProvider extends Provider<CardMutations, CardReads, CardEvent> {}

export type TreasuryProviders = { bank: BankProvider; card: CardProvider; solana: SolanaTreasuryProvider; bridge: LiquidityBridge }
