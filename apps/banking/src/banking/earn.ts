// Client for the ravfia-sdp-earn Worker, which holds the SDP API key and
// talks to the Solana Developer Platform (devnet Sandbox). The browser never
// sees the SDP key: it prepares an operation here, the customer reviews the
// returned terms, signs the returned transaction in their own wallet, and
// this client submits the signed transaction back through the Worker.
import { getBase64Encoder, getTransactionDecoder } from '@solana/kit'
import type { Transaction } from '@solana/kit'

// Only use a public, browser-safe URL here. Vite exposes this value to clients.
export const earnApiUrl = (import.meta.env?.VITE_EARN_API_URL || 'https://ravfia-sdp-earn.anthonycabalo2.workers.dev')
  .replace(/\/+$/, '')

// The devnet USDC mint the SDP Steakhouse USDC strategy
// (earn_strategy_c56821a4-41d6-4a8c-9b03-f20f56000014) accepts for deposits:
// the first entry of the strategy's depositMints list, read from the live
// SDP strategy record via the Worker (GET /earn/strategies) on 2026-12-03.
// This is Circle's devnet USDC mint.
export const DEVNET_USDC_MINT: string = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'
export const USDC_DECIMALS = 6

export class EarnApiError extends Error {}

export interface EarnAmount {
  mint: string
  value: string
}

export interface EarnNextAction {
  type?: string
  transaction?: string
  actionId?: string
  id?: string
  version?: number
  [key: string]: unknown
}

export interface EarnOperation {
  id: string
  status?: string
  terms?: Record<string, unknown>
  nextAction?: EarnNextAction
  canCancel?: boolean
  version?: number
  [key: string]: unknown
}

export interface EarnPosition {
  id: string
  strategyId?: string
  [key: string]: unknown
}

interface PreparedOperation {
  operation: EarnOperation
  idempotencyKey: string
}

async function earnFetch(path: string, init?: RequestInit): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(`${earnApiUrl}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', ...init?.headers },
    })
  } catch {
    throw new EarnApiError('Could not reach the Earn service. Try again.')
  }
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
      ? body.error
      : `The Earn service returned ${response.status}.`
    throw new EarnApiError(message.includes('SDP_API_KEY')
      ? 'The Earn service is not configured yet. Its SDP API key still has to be set on the Worker.'
      : message)
  }
  return body
}

function asOperation(body: unknown): PreparedOperation {
  if (!body || typeof body !== 'object' || !('operation' in body) ||
    !body.operation || typeof body.operation !== 'object' || !('id' in body.operation)) {
    throw new EarnApiError('The Earn service returned an unexpected response.')
  }
  return {
    operation: body.operation as EarnOperation,
    idempotencyKey: 'idempotencyKey' in body && typeof body.idempotencyKey === 'string' ? body.idempotencyKey : '',
  }
}

export async function prepareEarnDeposit(input: {
  ownerAddress: string
  amount: EarnAmount
  slippageBps?: number
  feePayer?: string
  // Reuse the same key when retrying a prepare whose response may have
  // been lost, so SDP returns the same operation instead of a second one.
  idempotencyKey?: string
}): Promise<PreparedOperation> {
  return asOperation(await earnFetch('/earn/deposit', { method: 'POST', body: JSON.stringify(input) }))
}

export async function prepareEarnWithdrawal(input: {
  positionId: string
  amount: { kind: 'all' } | { kind: 'shares'; value: string } | { kind: 'token' | 'intermediate'; mint: string; value: string }
  slippageBps?: number
  feePayer?: string
  idempotencyKey?: string
}): Promise<PreparedOperation> {
  return asOperation(await earnFetch('/earn/withdraw', { method: 'POST', body: JSON.stringify(input) }))
}

function operationFromBody(body: unknown): EarnOperation {
  if (!body || typeof body !== 'object' || !('operation' in body)) {
    throw new EarnApiError('The Earn service returned an unexpected response.')
  }
  return asOperation({ operation: (body as { operation?: unknown }).operation, idempotencyKey: '' }).operation
}

export async function submitEarnOperation(input: {
  operationId: string
  actionId: string
  version: number
  idempotencyKey: string
  signedTransaction?: string
}): Promise<EarnOperation> {
  // An empty key is omitted, not sent: the Worker then falls back to the
  // key it stored at prepare time instead of rejecting the request.
  const { idempotencyKey, ...rest } = input
  const body = await earnFetch('/earn/submit', {
    method: 'POST',
    body: JSON.stringify(idempotencyKey ? { ...rest, idempotencyKey } : rest),
  })
  return operationFromBody(body)
}

export async function fetchEarnOperation(operationId: string): Promise<EarnOperation> {
  const body = await earnFetch(`/earn/operation/${encodeURIComponent(operationId)}`)
  return operationFromBody(body)
}

export async function refreshEarnOperation(input: {
  operationId: string
  actionId: string
  version: number
  optionId?: string
  idempotencyKey: string
}): Promise<EarnOperation> {
  const { idempotencyKey, ...rest } = input
  const body = await earnFetch('/earn/refresh', {
    method: 'POST',
    body: JSON.stringify(idempotencyKey ? { ...rest, idempotencyKey } : rest),
  })
  return operationFromBody(body)
}

export async function cancelEarnOperation(input: {
  operation: EarnOperation
  idempotencyKey: string
}): Promise<EarnOperation> {
  const { idempotencyKey, ...rest } = input
  const body = await earnFetch('/earn/cancel', {
    method: 'POST',
    body: JSON.stringify(idempotencyKey ? { ...rest, idempotencyKey } : rest),
  })
  return operationFromBody(body)
}

export async function fetchEarnPositions(ownerAddress: string): Promise<EarnPosition[]> {
  const body = await earnFetch(`/earn/positions?owner=${encodeURIComponent(ownerAddress)}`)
  if (!body || typeof body !== 'object' || !('positions' in body) || !Array.isArray(body.positions)) {
    throw new EarnApiError('The Earn service returned an unexpected response.')
  }
  return body.positions as EarnPosition[]
}

export async function fetchEarnActivity(ownerAddress: string): Promise<EarnOperation[]> {
  const body = await earnFetch(`/earn/activity?owner=${encodeURIComponent(ownerAddress)}`)
  if (!body || typeof body !== 'object' || !('activity' in body) || !Array.isArray(body.activity)) {
    throw new EarnApiError('The Earn service returned an unexpected response.')
  }
  return body.activity as EarnOperation[]
}

// USDC amounts are entered as a decimal string and sent to SDP as an integer
// string of the token's smallest unit (6 decimals), matching how the lending
// flow converts SOL decimals to exact lamports.
export function decodeUsdcAmount(input: string): bigint {
  if (!/^(?:0|[1-9]\d{0,12})(?:\.\d{1,6})?$/.test(input)) {
    throw new EarnApiError('Enter a USDC amount with up to 6 decimal places.')
  }
  const [whole, fraction = ''] = input.split('.')
  const amount = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(USDC_DECIMALS, '0'))
  if (amount === 0n) throw new EarnApiError('Enter a USDC amount greater than zero.')
  return amount
}

export function formatUsdc(units: bigint): string {
  const whole = (units / 1_000_000n).toLocaleString('en-US')
  const fraction = (units % 1_000_000n).toString().padStart(USDC_DECIMALS, '0').replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

// The parts of a prepared operation the submit call needs, taken from the
// operation itself. The customer signs exactly the returned transaction;
// nothing about it is rebuilt or altered here. Only a wallet-sign action
// is handled: SDP can instead ask for an option choice (select_option), a
// provider signature (sign_in_provider), or refreshed terms (refresh) —
// those are named, never silently treated as a signing request. When the
// expected signer is known, a transaction that needs any other signer
// (for example a separate fee payer who must co-sign) is rejected up
// front instead of failing signature verification with the wrong message.
const signableActionTypes = new Set(['sign_transaction', 'sign', 'transaction'])

export function nextActionForSubmit(operation: EarnOperation, expectedSigner?: string): {
  actionId: string
  version: number
  transactionBytes: Uint8Array
  transaction: Transaction
} {
  const action = operation.nextAction
  if (!action || typeof action.transaction !== 'string' || action.transaction.length === 0) {
    throw new EarnApiError('This operation has no transaction for the wallet to sign.')
  }
  if (typeof action.type === 'string' && !signableActionTypes.has(action.type)) {
    throw new EarnApiError(action.type === 'select_option'
      ? 'This operation needs an exit route chosen first. That step is not supported on this page yet.'
      : action.type === 'sign_in_provider'
        ? 'This operation is signed by its provider, not by your wallet. Keep tracking it instead of approving it here.'
        : `This operation's next step (${action.type}) is not a wallet signing step.`)
  }
  const actionId = action.actionId ?? action.id
  const version = action.version ?? operation.version
  if (!actionId || typeof version !== 'number') {
    throw new EarnApiError('This operation is missing the action details needed to submit it.')
  }
  let transactionBytes: Uint8Array
  let transaction: Transaction
  try {
    transactionBytes = Uint8Array.from(getBase64Encoder().encode(action.transaction))
    transaction = getTransactionDecoder().decode(transactionBytes)
  } catch {
    throw new EarnApiError('The Earn service returned a transaction the wallet cannot sign.')
  }
  if (expectedSigner) {
    const signers = Object.keys(transaction.signatures)
    if (signers.some(signer => signer !== expectedSigner)) {
      throw new EarnApiError('This operation needs a co-signer (such as a separate fee payer) and cannot be completed from this page.')
    }
  }
  return { actionId, version, transactionBytes, transaction }
}

const terminalStatuses = new Set(['completed', 'failed', 'cancelled', 'canceled', 'expired', 'rejected'])

export function isTerminalOperation(operation: EarnOperation): boolean {
  return typeof operation.status === 'string' && terminalStatuses.has(operation.status.toLowerCase())
}

export function isCompletedOperation(operation: EarnOperation): boolean {
  return typeof operation.status === 'string' && operation.status.toLowerCase() === 'completed'
}

// Poll the operation until SDP reports a terminal state. Submission is
// asynchronous on SDP's side (signing, broadcast, settlement), so a prepared
// or submitted operation is tracked, never recreated.
export async function pollEarnOperation(
  operationId: string,
  onUpdate?: (operation: EarnOperation) => void,
  attempts = 30,
  delayMs = 2000,
): Promise<EarnOperation> {
  let last: EarnOperation | undefined
  for (let attempt = 0; attempt < attempts; attempt++) {
    last = await fetchEarnOperation(operationId)
    onUpdate?.(last)
    if (isTerminalOperation(last)) return last
    if (attempt < attempts - 1) await new Promise(resolve => setTimeout(resolve, delayMs))
  }
  if (!last) throw new EarnApiError('Could not read the operation from the Earn service.')
  return last
}
