import { getTransferSolInstruction, SYSTEM_PROGRAM_ADDRESS } from '@solana-program/system'
import {
  AccountRole, address, appendTransactionMessageInstruction, compileTransaction, createNoopSigner,
  createSolanaRpc, createTransactionMessage, devnet, getAddressDecoder, getAddressEncoder, getBase64Decoder, getBase64Encoder,
  getBase64EncodedWireTransaction, getI64Encoder, getProgramDerivedAddress, getPublicKeyFromAddress,
  getSignatureFromTransaction, getTransactionDecoder, getTransactionEncoder, getU64Encoder, getUtf8Encoder,
  isAddress, isFullySignedTransaction, lamports, pipe,
  setTransactionMessageFeePayer, setTransactionMessageLifetimeUsingBlockhash, verifySignature,
} from '@solana/kit'
import type { Address, ReadonlyUint8Array, Signature, Transaction, TransactionMessageBytesBase64 } from '@solana/kit'
import { Context, Data, Effect, Layer, ManagedRuntime, Schema } from 'effect'

export const chain = 'solana:devnet'
export const programAddress = address('Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD')
// Only use a public, browser-safe URL here. Vite exposes this value to clients.
const rpcUrl = devnet(import.meta.env?.VITE_SOLANA_RPC_URL || 'https://api.devnet.solana.com')
export const explorerUrl = (signature: string) =>
  `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=devnet`

class BankingError extends Data.TaggedError('BankingError')<{ message: string }> {}

const transferForm = Schema.Struct({
  recipient: Schema.String.check(Schema.makeFilter(isAddress)),
  amount: Schema.String.check(Schema.isPattern(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,9})?$/)),
})

export const decodeTransfer = (input: unknown, payer: Address) => Effect.gen(function* () {
  const form = yield* Schema.decodeUnknownEffect(transferForm)(input).pipe(
    Effect.mapError(() => new BankingError({ message: 'Enter a Solana address and an amount with up to 9 decimal places.' })),
  )
  const recipient = address(form.recipient)
  const [whole, fraction = ''] = form.amount.split('.')
  const amount = BigInt(whole) * 1_000_000_000n + BigInt(fraction.padEnd(9, '0'))
  if (recipient === payer || amount === 0n) {
    return yield* new BankingError({ message: 'Choose a different recipient and an amount greater than zero.' })
  }
  return { recipient, amount: lamports(amount) }
})

export function formatSol(amount: bigint) {
  const whole = (amount / 1_000_000_000n).toLocaleString('en-US')
  const fraction = (amount % 1_000_000_000n).toString().padStart(9, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

const SolanaRpc = Context.Service<ReturnType<typeof createSolanaRpc>>('ravf/SolanaRpc')
export const bankingRuntime = ManagedRuntime.make(Layer.succeed(SolanaRpc, createSolanaRpc(rpcUrl)))

function rpcEffect<A>(message: string, run: (signal: AbortSignal) => Promise<A>) {
  return Effect.tryPromise({
    try: run,
    catch: () => new BankingError({ message }),
  }).pipe(Effect.timeoutOrElse({
    duration: '15 seconds',
    orElse: () => Effect.fail(new BankingError({ message })),
  }))
}

export const readAccount = (payer: Address) => Effect.gen(function* () {
  const rpc = yield* SolanaRpc
  const [balance, activity] = yield* Effect.all([
    rpcEffect('Could not load your devnet balance.', abortSignal =>
      rpc.getBalance(payer, { commitment: 'confirmed' }).send({ abortSignal })).pipe(Effect.result),
    rpcEffect('Could not load your devnet activity.', abortSignal =>
      rpc.getSignaturesForAddress(payer, { commitment: 'confirmed', limit: 12 }).send({ abortSignal })).pipe(Effect.result),
  ], { concurrency: 'unbounded' })
  return {
    balance: balance._tag === 'Success' ? balance.success.value : undefined,
    activity: activity._tag === 'Success' ? activity.success : undefined,
    balanceError: balance._tag === 'Failure' ? balance.failure.message : undefined,
    activityError: activity._tag === 'Failure' ? activity.failure.message : undefined,
  }
})

export const readHistory = (payer: Address, sortOrder: 'asc' | 'desc', paginationToken?: string) =>
  Effect.gen(function* () {
    const rpc = yield* SolanaRpc
    return yield* rpcEffect('Complete history is unavailable from this Devnet RPC provider.', abortSignal =>
      rpc.getTransactionsForAddress(payer, {
        commitment: 'confirmed', filters: { tokenAccounts: 'all' }, limit: 20,
        sortOrder, transactionDetails: 'signatures',
        ...(paginationToken ? { paginationToken } : {}),
      }).send({ abortSignal }))
  })

// Anchor Loan discriminator and serialized fields, as defined by the RavF IDL.
const loanDiscriminator = [20, 195, 70, 117, 165, 227, 182, 1]
const loanAccountSize = 153
const loanBase64Length = 4 * Math.ceil(loanAccountSize / 3)

export function decodeLoan(bytes: ReadonlyUint8Array) {
  if (bytes.length !== loanAccountSize || !loanDiscriminator.every((byte, index) => bytes[index] === byte)) return null
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const addressDecoder = getAddressDecoder()
  return {
    market: addressDecoder.decode(bytes.slice(8, 40)),
    lender: addressDecoder.decode(bytes.slice(40, 72)),
    borrower: addressDecoder.decode(bytes.slice(72, 104)),
    principal: data.getBigUint64(112, true),
    totalDue: data.getBigUint64(120, true),
    dueAt: data.getBigInt64(128, true),
    outstanding: data.getBigUint64(136, true),
  }
}

function fetchAccountBytes(accountAddress: Address, expectedBase64Length: number) {
  return rpcEffect('Could not read the account from Devnet. Try again.', async signal => {
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [
        accountAddress, { encoding: 'base64', commitment: 'confirmed' },
      ] }),
      signal,
    })
    if (!response.ok) throw new Error('Devnet HTTP request failed')
    const body: unknown = await response.json()
    if (!body || typeof body !== 'object' || !('result' in body) ||
        !body.result || typeof body.result !== 'object' || !('value' in body.result)) {
      throw new Error('Invalid Devnet RPC response')
    }
    const { value } = body.result
    if (!value || typeof value !== 'object' || !('owner' in value) || value.owner !== programAddress ||
        !('executable' in value) || value.executable !== false || !('data' in value) ||
        !Array.isArray(value.data) || value.data[1] !== 'base64' || typeof value.data[0] !== 'string' ||
        value.data[0].length !== expectedBase64Length) return null
    // The account's integers come from the account bytes, not from RPC metadata such as rentEpoch.
    return getBase64Encoder().encode(value.data[0])
  })
}

export const readLoan = (loanAddress: Address) => Effect.gen(function* () {
  const bytes = yield* fetchAccountBytes(loanAddress, loanBase64Length)
  return bytes === null ? null : decodeLoan(bytes)
})

// Anchor Market discriminator, sha256("account:Market")[:8]. Layout after the
// discriminator: authority (32), max_loan_to_value_bps u16, liquidation_threshold_bps
// u16, bump u8, paused u8. 46 bytes total.
const marketDiscriminator = [219, 190, 213, 55, 0, 227, 198, 154]
const marketAccountSize = 46
const marketBase64Length = 4 * Math.ceil(marketAccountSize / 3)

export function decodeMarket(bytes: ReadonlyUint8Array) {
  if (bytes.length !== marketAccountSize || !marketDiscriminator.every((byte, index) => bytes[index] === byte)) return null
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return {
    authority: getAddressDecoder().decode(bytes.slice(8, 40)),
    maxLoanToValueBps: data.getUint16(40, true),
    liquidationThresholdBps: data.getUint16(42, true),
    paused: bytes[45] !== 0,
  }
}

export const readMarket = (marketAddress: Address) => Effect.gen(function* () {
  const bytes = yield* fetchAccountBytes(marketAddress, marketBase64Length)
  return bytes === null ? null : decodeMarket(bytes)
})

// Market PDA seeds ["market", lender], loan PDA seeds ["loan", market,
// borrower, loan_id u64 LE], per programs/ravf-lending/src/lib.rs.
export async function deriveMarketAddress(lender: Address) {
  const [marketAddress] = await getProgramDerivedAddress({
    programAddress,
    seeds: [getUtf8Encoder().encode('market'), getAddressEncoder().encode(lender)],
  })
  return marketAddress
}

export async function deriveLoanAddress(market: Address, borrower: Address, loanId: bigint) {
  const [loanAddress] = await getProgramDerivedAddress({
    programAddress,
    seeds: [
      getUtf8Encoder().encode('loan'),
      getAddressEncoder().encode(market),
      getAddressEncoder().encode(borrower),
      getU64Encoder().encode(loanId),
    ],
  })
  return loanAddress
}

export const prepareTransfer = (input: unknown, payer: Address) => Effect.gen(function* () {
  const { recipient, amount } = yield* decodeTransfer(input, payer)
  const rpc = yield* SolanaRpc
  const { value: lifetime } = yield* rpcEffect('Could not reach Solana Devnet to prepare the transfer. Try again.', abortSignal =>
    rpc.getLatestBlockhash({ commitment: 'confirmed' }).send({ abortSignal }))
  const transaction = pipe(
    createTransactionMessage({ version: 0 }),
    message => setTransactionMessageFeePayer(payer, message),
    message => setTransactionMessageLifetimeUsingBlockhash(lifetime, message),
    message => appendTransactionMessageInstruction(
      getTransferSolInstruction({ source: createNoopSigner(payer), destination: recipient, amount }),
      message,
    ),
    compileTransaction,
  )
  const fee = yield* rpcEffect('Could not estimate the network fee.', abortSignal =>
    rpc.getFeeForMessage(getBase64Decoder().decode(transaction.messageBytes) as TransactionMessageBytesBase64, {
      commitment: 'confirmed',
    }).send({ abortSignal }))
  if (fee.value === null) {
    return yield* new BankingError({ message: 'The network could not estimate a fee. Review the transfer again.' })
  }
  const simulation = yield* rpcEffect('Could not check the transfer on Solana Devnet. Try again.', abortSignal =>
    rpc.simulateTransaction(getBase64EncodedWireTransaction(transaction), {
      encoding: 'base64', commitment: 'confirmed', sigVerify: false,
    }).send({ abortSignal }))
  if (simulation.value.err !== null) {
    return yield* new BankingError({ message: 'This transfer did not pass Devnet’s checks. Check the recipient and make sure you have enough SOL for the amount and fee.' })
  }
  return { recipient, amount, transaction, fee: fee.value }
})

// Anchor repay_loan discriminator, sha256("global:repay_loan")[:8]. Args are
// amount then expected_remaining, both u64 little-endian. Account order matches
// RepayLoan in programs/ravf-lending/src/lib.rs: borrower (signer), lender,
// loan PDA, system program. Only the borrower signs.
const repayLoanDiscriminator = [224, 93, 144, 77, 61, 17, 137, 54]

export function buildRepayInstruction(input: {
  borrower: Address
  lender: Address
  loan: Address
  amount: bigint
  expectedRemaining: bigint
}) {
  const data = new Uint8Array([
    ...repayLoanDiscriminator,
    ...getU64Encoder().encode(input.amount),
    ...getU64Encoder().encode(input.expectedRemaining),
  ])
  return {
    programAddress,
    accounts: [
      { address: input.borrower, role: AccountRole.WRITABLE_SIGNER },
      { address: input.lender, role: AccountRole.WRITABLE },
      { address: input.loan, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data,
  }
}

const repayForm = Schema.Struct({
  amount: Schema.String.check(Schema.isPattern(/^(?:0|[1-9]\d{0,9})(?:\.\d{1,9})?$/)),
})

export const decodeRepayAmount = (input: unknown, outstanding: bigint) => Effect.gen(function* () {
  const form = yield* Schema.decodeUnknownEffect(repayForm)(input).pipe(
    Effect.mapError(() => new BankingError({ message: 'Enter an amount with up to 9 decimal places.' })),
  )
  const [whole, fraction = ''] = form.amount.split('.')
  const amount = BigInt(whole) * 1_000_000_000n + BigInt(fraction.padEnd(9, '0'))
  if (amount === 0n || amount > outstanding) {
    return yield* new BankingError({ message: 'Enter an amount greater than zero and no more than the remaining balance.' })
  }
  return lamports(amount)
})

export const prepareRepay = (input: unknown, loanAddress: Address, borrower: Address) => Effect.gen(function* () {
  // The loan PDA is the source of truth: re-read it here so expected_remaining
  // is fresh. A stale balance fails on-chain with StaleLoanBalance.
  const loan = yield* readLoan(loanAddress)
  if (!loan) {
    return yield* new BankingError({ message: 'No Ravfia loan was found at that address on Devnet.' })
  }
  if (loan.borrower !== borrower) {
    return yield* new BankingError({ message: 'The connected wallet is not the borrower on this loan.' })
  }
  const amount = yield* decodeRepayAmount(input, loan.outstanding)
  const rpc = yield* SolanaRpc
  const { value: lifetime } = yield* rpcEffect('Could not reach Solana Devnet to prepare the repayment. Try again.', abortSignal =>
    rpc.getLatestBlockhash({ commitment: 'confirmed' }).send({ abortSignal }))
  const transaction = pipe(
    createTransactionMessage({ version: 0 }),
    message => setTransactionMessageFeePayer(borrower, message),
    message => setTransactionMessageLifetimeUsingBlockhash(lifetime, message),
    message => appendTransactionMessageInstruction(
      buildRepayInstruction({
        borrower,
        lender: loan.lender,
        loan: loanAddress,
        amount,
        expectedRemaining: loan.outstanding,
      }),
      message,
    ),
    compileTransaction,
  )
  const fee = yield* rpcEffect('Could not estimate the network fee.', abortSignal =>
    rpc.getFeeForMessage(getBase64Decoder().decode(transaction.messageBytes) as TransactionMessageBytesBase64, {
      commitment: 'confirmed',
    }).send({ abortSignal }))
  if (fee.value === null) {
    return yield* new BankingError({ message: 'The network could not estimate a fee. Review the repayment again.' })
  }
  const simulation = yield* rpcEffect('Could not check the repayment on Solana Devnet. Try again.', abortSignal =>
    rpc.simulateTransaction(getBase64EncodedWireTransaction(transaction), {
      encoding: 'base64', commitment: 'confirmed', sigVerify: false,
    }).send({ abortSignal }))
  if (simulation.value.err !== null) {
    return yield* new BankingError({ message: 'This repayment did not pass Devnet’s checks. The loan balance may have changed, or the wallet may not hold enough SOL for the payment and fee — look the loan up again before retrying.' })
  }
  return { loan, amount, expectedRemaining: loan.outstanding, transaction, fee: fee.value }
})

// Anchor fund_loan discriminator, sha256("global:fund_loan")[:8]. Args are
// loan_id u64 LE, principal u64 LE, total_due u64 LE, due_at i64 LE. Account
// order matches FundLoan in programs/ravf-lending/src/lib.rs: lender (signer),
// borrower (signer), market PDA, loan PDA, system program. Both lender and
// borrower sign the same transaction.
const fundLoanDiscriminator = [50, 221, 51, 13, 3, 142, 116, 215]

export function buildFundInstruction(input: {
  lender: Address
  borrower: Address
  market: Address
  loan: Address
  loanId: bigint
  principal: bigint
  totalDue: bigint
  dueAt: bigint
}) {
  const data = new Uint8Array([
    ...fundLoanDiscriminator,
    ...getU64Encoder().encode(input.loanId),
    ...getU64Encoder().encode(input.principal),
    ...getU64Encoder().encode(input.totalDue),
    ...getI64Encoder().encode(input.dueAt),
  ])
  return {
    programAddress,
    accounts: [
      { address: input.lender, role: AccountRole.WRITABLE_SIGNER },
      { address: input.borrower, role: AccountRole.WRITABLE_SIGNER },
      { address: input.market, role: AccountRole.READONLY },
      { address: input.loan, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data,
  }
}

const solAmount = /^(?:0|[1-9]\d{0,9})(?:\.\d{1,9})?$/
const fundForm = Schema.Struct({
  borrower: Schema.String.check(Schema.makeFilter(isAddress)),
  principal: Schema.String.check(Schema.isPattern(solAmount)),
  totalDue: Schema.String.check(Schema.isPattern(solAmount)),
  dueAt: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/)),
  loanId: Schema.String.check(Schema.isPattern(/^[1-9]\d{0,18}$/)),
})

function solToLamports(amount: string) {
  const [whole, fraction = ''] = amount.split('.')
  return BigInt(whole) * 1_000_000_000n + BigInt(fraction.padEnd(9, '0'))
}

export const decodeFundTerms = (input: unknown, lender: Address) => Effect.gen(function* () {
  const form = yield* Schema.decodeUnknownEffect(fundForm)(input).pipe(
    Effect.mapError(() => new BankingError({ message: 'Enter a borrower address, amounts with up to 9 decimal places, a due date, and a loan number.' })),
  )
  const borrower = address(form.borrower)
  if (borrower === lender) {
    return yield* new BankingError({ message: 'The borrower must be a different wallet from the lender.' })
  }
  const principal = solToLamports(form.principal)
  const totalDue = solToLamports(form.totalDue)
  if (principal === 0n || totalDue < principal) {
    return yield* new BankingError({ message: 'Enter a principal greater than zero and a total due that is at least the principal.' })
  }
  const [year, month, day] = form.dueAt.split('-').map(Number)
  const dueAt = BigInt(Math.floor(Date.UTC(year, month - 1, day) / 1000))
  if (dueAt <= BigInt(Math.floor(Date.now() / 1000))) {
    return yield* new BankingError({ message: 'Pick a due date in the future.' })
  }
  const loanId = BigInt(form.loanId)
  if (loanId >= 1n << 64n) {
    return yield* new BankingError({ message: 'Pick a smaller loan number.' })
  }
  return { borrower, principal: lamports(principal), totalDue: lamports(totalDue), dueAt, loanId }
})

export const prepareFund = (input: unknown, lender: Address) => Effect.gen(function* () {
  const terms = yield* decodeFundTerms(input, lender)
  const marketAddress = yield* Effect.tryPromise({
    try: () => deriveMarketAddress(lender),
    catch: () => new BankingError({ message: 'Could not derive the market address. Try again.' }),
  })
  const market = yield* readMarket(marketAddress)
  if (!market) {
    return yield* new BankingError({ message: 'No Ravfia market was found for this lender on Devnet. The market must be set up before funding a loan.' })
  }
  if (market.authority !== lender) {
    return yield* new BankingError({ message: 'This wallet is not the authority for its Ravfia market.' })
  }
  if (market.paused) {
    return yield* new BankingError({ message: 'This Ravfia market is paused for new loans.' })
  }
  const loanAddress = yield* Effect.tryPromise({
    try: () => deriveLoanAddress(marketAddress, terms.borrower, terms.loanId),
    catch: () => new BankingError({ message: 'Could not derive the loan address. Try again.' }),
  })
  const existing = yield* readLoan(loanAddress)
  if (existing) {
    return yield* new BankingError({ message: 'A loan already exists for this loan number. Generate a new loan number and try again.' })
  }
  const rpc = yield* SolanaRpc
  const { value: lifetime } = yield* rpcEffect('Could not reach Solana Devnet to prepare the funding. Try again.', abortSignal =>
    rpc.getLatestBlockhash({ commitment: 'confirmed' }).send({ abortSignal }))
  const transaction = pipe(
    createTransactionMessage({ version: 0 }),
    message => setTransactionMessageFeePayer(lender, message),
    message => setTransactionMessageLifetimeUsingBlockhash(lifetime, message),
    message => appendTransactionMessageInstruction(
      buildFundInstruction({
        lender,
        borrower: terms.borrower,
        market: marketAddress,
        loan: loanAddress,
        loanId: terms.loanId,
        principal: terms.principal,
        totalDue: terms.totalDue,
        dueAt: terms.dueAt,
      }),
      message,
    ),
    compileTransaction,
  )
  const fee = yield* rpcEffect('Could not estimate the network fee.', abortSignal =>
    rpc.getFeeForMessage(getBase64Decoder().decode(transaction.messageBytes) as TransactionMessageBytesBase64, {
      commitment: 'confirmed',
    }).send({ abortSignal }))
  if (fee.value === null) {
    return yield* new BankingError({ message: 'The network could not estimate a fee. Review the funding again.' })
  }
  const simulation = yield* rpcEffect('Could not check the funding on Solana Devnet. Try again.', abortSignal =>
    rpc.simulateTransaction(getBase64EncodedWireTransaction(transaction), {
      encoding: 'base64', commitment: 'confirmed', sigVerify: false,
    }).send({ abortSignal }))
  if (simulation.value.err !== null) {
    return yield* new BankingError({ message: 'This funding did not pass Devnet’s checks. The market may have changed, or the lender wallet may not hold enough SOL for the principal and fee — review the funding again before retrying.' })
  }
  return { lender, ...terms, market: marketAddress, loan: loanAddress, transaction, fee: fee.value }
})

export type PreparedTransfer = Effect.Success<ReturnType<typeof prepareTransfer>>
export type PreparedRepay = Effect.Success<ReturnType<typeof prepareRepay>>
export type PreparedFund = Effect.Success<ReturnType<typeof prepareFund>>
export type AccountSnapshot = Effect.Success<ReturnType<typeof readAccount>>

function checkSignedTransaction(reviewed: Transaction, signedBytes: Uint8Array) {
  const signed = getTransactionDecoder().decode(signedBytes)
  if (signed.messageBytes.length !== reviewed.messageBytes.length ||
    !reviewed.messageBytes.every((byte, index) => signed.messageBytes[index] === byte) ||
    !isFullySignedTransaction(signed) ||
    signedBytes.length !== getTransactionEncoder().encode(signed).length) {
    throw new Error('Unexpected signed transaction')
  }
  return signed
}

async function verifySignerSignature(signed: ReturnType<typeof checkSignedTransaction>, signer: Address) {
  const signature = signed.signatures[signer]
  if (!signature || !await verifySignature(await getPublicKeyFromAddress(signer), signature, signed.messageBytes)) {
    throw new Error('Invalid signer signature')
  }
}

export function verifySignedTransaction(reviewed: Transaction, signedBytes: Uint8Array, payer: Address) {
  return Effect.tryPromise({
    try: async () => {
      const signed = checkSignedTransaction(reviewed, signedBytes)
      await verifySignerSignature(signed, payer)
      return { signature: getSignatureFromTransaction(signed), wire: getBase64EncodedWireTransaction(signed) }
    },
    catch: () => new BankingError({ message: 'The wallet returned an invalid or modified transaction. Nothing was broadcast.' }),
  })
}

// The fund transaction is signed by the lender first, then the borrower, in
// the same browser session. Both signatures must cover the reviewed message.
export function verifySignedFundTransaction(reviewed: Transaction, signedBytes: Uint8Array, lender: Address, borrower: Address) {
  return Effect.tryPromise({
    try: async () => {
      const signed = checkSignedTransaction(reviewed, signedBytes)
      await verifySignerSignature(signed, lender)
      await verifySignerSignature(signed, borrower)
      return { signature: getSignatureFromTransaction(signed), wire: getBase64EncodedWireTransaction(signed) }
    },
    catch: () => new BankingError({ message: 'The wallets returned an invalid or modified transaction. Nothing was broadcast.' }),
  })
}

export const broadcastTransfer = (wire: ReturnType<typeof getBase64EncodedWireTransaction>) =>
  Effect.gen(function* () {
    const rpc = yield* SolanaRpc
    return yield* rpcEffect('Broadcast response unavailable.', abortSignal =>
      rpc.sendTransaction(wire, {
        encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 0n,
      }).send({ abortSignal }))
  })

export const watchTransfer = (signature: Signature) => Effect.gen(function* () {
  const rpc = yield* SolanaRpc
  for (let attempt = 0; attempt < 12; attempt++) {
    const response = yield* rpcEffect('Confirmation is temporarily unavailable.', abortSignal =>
      rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }).send({ abortSignal }))
    const status = response.value[0]
    if (status?.err) {
      if (status.confirmationStatus === 'finalized') return 'failed' as const
    } else if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      return 'confirmed' as const
    }
    if (attempt < 11) yield* Effect.sleep('2 seconds')
  }
  return 'unknown' as const
})

export const reconcileTransfer = (signature: Signature) => watchTransfer(signature).pipe(
  Effect.orElseSucceed(() => 'unknown' as const),
)

// Losing the send response does not tell us whether the transaction landed.
// Never send again here: resolve the signature verified before the first send.
export const sendAndReconcile = ({ signature, wire }: {
  signature: Signature
  wire: ReturnType<typeof getBase64EncodedWireTransaction>
}) => Effect.gen(function* () {
  yield* broadcastTransfer(wire).pipe(Effect.result)
  return yield* reconcileTransfer(signature)
})

export type TransferReceipt = {
  signature: Signature
  status: 'checking' | Effect.Success<ReturnType<typeof reconcileTransfer>>
}

export const transferStatusText: Record<TransferReceipt['status'], string> = {
  checking: 'Checking Devnet for confirmation…',
  confirmed: 'Confirmed on Devnet.',
  failed: 'Devnet finalized the transaction as failed.',
  unknown: 'Transaction outcome unknown. Check the original signature before trying again.',
}
