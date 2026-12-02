import { getTransferSolInstruction } from '@solana-program/system'
import {
  address, appendTransactionMessageInstruction, compileTransaction, createNoopSigner,
  createSolanaRpc, createTransactionMessage, devnet, getBase64Decoder, getBase64Encoder,
  getBase64EncodedWireTransaction, getPublicKeyFromAddress, getSignatureFromTransaction, getTransactionDecoder,
  getTransactionEncoder, isAddress, isFullySignedTransaction, lamports, pipe,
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
  return {
    principal: data.getBigUint64(112, true),
    totalDue: data.getBigUint64(120, true),
    dueAt: data.getBigInt64(128, true),
    outstanding: data.getBigUint64(136, true),
  }
}

export const readLoan = (loanAddress: Address) => Effect.gen(function* () {
  return yield* rpcEffect('Could not read the loan account from Devnet. Try again.', async signal => {
    // The loan's integers come from the account bytes, not from RPC metadata such as rentEpoch.
    const response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getAccountInfo', params: [
        loanAddress, { encoding: 'base64', commitment: 'confirmed' },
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
        value.data[0].length !== loanBase64Length) return null
    return decodeLoan(getBase64Encoder().encode(value.data[0]))
  })
})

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

export type PreparedTransfer = Effect.Success<ReturnType<typeof prepareTransfer>>
export type AccountSnapshot = Effect.Success<ReturnType<typeof readAccount>>

export function verifySignedTransaction(reviewed: Transaction, signedBytes: Uint8Array, payer: Address) {
  return Effect.tryPromise({
    try: async () => {
      const signed = getTransactionDecoder().decode(signedBytes)
      if (signed.messageBytes.length !== reviewed.messageBytes.length ||
        !reviewed.messageBytes.every((byte, index) => signed.messageBytes[index] === byte) ||
        !isFullySignedTransaction(signed) ||
        signedBytes.length !== getTransactionEncoder().encode(signed).length) {
        throw new Error('Unexpected signed transaction')
      }
      const payerSignature = signed.signatures[payer]
      if (!payerSignature || !await verifySignature(await getPublicKeyFromAddress(payer), payerSignature, signed.messageBytes)) {
        throw new Error('Invalid payer signature')
      }
      return { signature: getSignatureFromTransaction(signed), wire: getBase64EncodedWireTransaction(signed) }
    },
    catch: () => new BankingError({ message: 'The wallet returned an invalid or modified transaction. Nothing was broadcast.' }),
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
      rpc.getSignatureStatuses([signature]).send({ abortSignal }))
    const status = response.value[0]
    if (status?.err) return 'failed' as const
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      return 'confirmed' as const
    }
    if (attempt < 11) yield* Effect.sleep('2 seconds')
  }
  return 'unknown' as const
})
