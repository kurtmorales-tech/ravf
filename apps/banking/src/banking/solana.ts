import { getTransferSolInstruction } from '@solana-program/system'
import {
  address, appendTransactionMessageInstruction, compileTransaction, createNoopSigner,
  createSolanaRpc, createTransactionMessage, devnet, getBase64Decoder, getBase64Encoder,
  getBase64EncodedWireTransaction, getPublicKeyFromAddress, getSignatureFromTransaction, getTransactionDecoder,
  getTransactionEncoder, isAddress, isFullySignedTransaction, isSolanaError, lamports, pipe,
  SOLANA_ERROR__JSON_RPC__INVALID_PARAMS,
  SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE,
  SOLANA_ERROR__JSON_RPC__SERVER_ERROR_TRANSACTION_SIGNATURE_VERIFICATION_FAILURE,
  SOLANA_ERROR__TRANSACTION_ERROR__ALREADY_PROCESSED,
  setTransactionMessageFeePayer, setTransactionMessageLifetimeUsingBlockhash, verifySignature,
} from '@solana/kit'
import type { Address, ReadonlyUint8Array, Signature, Transaction, TransactionMessageBytesBase64 } from '@solana/kit'
import { Context, Data, Effect, Layer, ManagedRuntime, Schema } from 'effect'

export const chain = 'solana:devnet'
export const devnetGenesisHash = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1'
export const programAddress = address('Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD')
// Only use a public, browser-safe URL here. Vite exposes this value to clients.
const rpcUrl = devnet(import.meta.env?.VITE_SOLANA_RPC_URL || 'https://api.devnet.solana.com')
export const explorerUrl = (signature: string) =>
  `https://explorer.solana.com/tx/${encodeURIComponent(signature)}?cluster=devnet`

class BankingError extends Data.TaggedError('BankingError')<{ message: string }> {}
class BroadcastRejected extends Data.TaggedError('BroadcastRejected')<{ message: string }> {}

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

export const verifyDevnet = Effect.gen(function* () {
  const rpc = yield* SolanaRpc
  const genesis = yield* rpcEffect('Could not verify the Solana Devnet connection. Try again.', abortSignal =>
    rpc.getGenesisHash().send({ abortSignal }))
  if (genesis !== devnetGenesisHash) {
    return yield* new BankingError({ message: 'This connection is not Solana Devnet. Transactions are blocked.' })
  }
})

export const readAccount = (payer: Address) => Effect.gen(function* () {
  const rpc = yield* SolanaRpc
  yield* verifyDevnet
  const [balance, activityResult] = yield* Effect.all([
    rpcEffect('Could not load your devnet balance.', abortSignal =>
      rpc.getBalance(payer, { commitment: 'confirmed' }).send({ abortSignal })).pipe(Effect.result),
    rpcEffect('Could not load your devnet activity.', abortSignal =>
      rpc.getSignaturesForAddress(payer, { commitment: 'confirmed', limit: 12 }).send({ abortSignal })).pipe(Effect.result),
  ], { concurrency: 'unbounded' })
  return {
    balance: balance._tag === 'Success' ? balance.success.value : undefined,
    slot: balance._tag === 'Success' ? balance.success.context.slot : undefined,
    observedAt: Date.now(),
    activity: activityResult._tag === 'Success' ? activityResult.success : undefined,
    balanceError: balance._tag === 'Failure' ? balance.failure.message : undefined,
    activityError: activityResult._tag === 'Failure' ? activityResult.failure.message : undefined,
  }
})

export const readHistory = (payer: Address, sortOrder: 'asc' | 'desc', paginationToken?: string) =>
  Effect.gen(function* () {
    const rpc = yield* SolanaRpc
    yield* verifyDevnet
    return yield* rpcEffect('Complete history is unavailable from this Devnet RPC provider.', abortSignal =>
      rpc.getTransactionsForAddress(payer, {
        commitment: 'confirmed', filters: { tokenAccounts: 'all' }, limit: 20,
        sortOrder, transactionDetails: 'signatures',
        ...(paginationToken ? { paginationToken } : {}),
      }).send({ abortSignal }))
  })

// Anchor Loan discriminator and serialized fields, as defined by the RavF IDL.
const loanDiscriminator = [20, 195, 70, 117, 165, 227, 182, 1]

export function decodeLoan(bytes: ReadonlyUint8Array) {
  if (bytes.length !== 153 || !loanDiscriminator.every((byte, index) => bytes[index] === byte)) return null
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const principal = data.getBigUint64(112, true)
  const totalDue = data.getBigUint64(120, true)
  const outstanding = data.getBigUint64(136, true)
  if (principal === 0n || totalDue < principal || outstanding > totalDue) return null
  return {
    principal,
    totalDue,
    dueAt: data.getBigInt64(128, true),
    outstanding,
  }
}

export const readLoan = (loanAddress: Address) => Effect.gen(function* () {
  const rpc = yield* SolanaRpc
  yield* verifyDevnet
  const { value } = yield* rpcEffect('Could not read the loan account from Devnet. Try again.', abortSignal =>
    rpc.getAccountInfo(loanAddress, { encoding: 'base64', commitment: 'confirmed' }).send({ abortSignal }))
  if (!value || value.owner !== programAddress || value.executable) return null
  return decodeLoan(getBase64Encoder().encode(value.data[0]))
})

export const prepareTransfer = (input: unknown, payer: Address) => Effect.gen(function* () {
  const { recipient, amount } = yield* decodeTransfer(input, payer)
  const rpc = yield* SolanaRpc
  yield* verifyDevnet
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
  const balance = yield* rpcEffect('Could not verify the available balance.', abortSignal =>
    rpc.getBalance(payer, { commitment: 'confirmed' }).send({ abortSignal }))
  if (balance.value < amount + fee.value) {
    return yield* new BankingError({ message: 'You need enough Devnet SOL for both the transfer and the network fee.' })
  }
  const simulation = yield* rpcEffect('Could not check the transfer on Solana Devnet. Try again.', abortSignal =>
    rpc.simulateTransaction(getBase64EncodedWireTransaction(transaction), {
      encoding: 'base64', commitment: 'confirmed', sigVerify: false,
    }).send({ abortSignal }))
  if (simulation.value.err !== null) {
    return yield* new BankingError({ message: 'This transfer did not pass Devnet’s checks. Check the recipient and make sure you have enough SOL for the amount and fee.' })
  }
  return { recipient, amount, transaction, fee: fee.value, lifetime, preparedAt: Date.now() }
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
    yield* verifyDevnet.pipe(Effect.mapError(error => new BroadcastRejected({ message: error.message })))
    return yield* Effect.tryPromise({
      try: abortSignal => rpc.sendTransaction(wire, {
        encoding: 'base64', preflightCommitment: 'confirmed', maxRetries: 0n,
      }).send({ abortSignal }),
      catch: error => {
        // Only explicit pre-submission rejections are safe to release. Transport
        // failures can hide an accepted transaction and must retain its receipt.
        if (isSolanaError(error, SOLANA_ERROR__JSON_RPC__INVALID_PARAMS) ||
          (isSolanaError(error, SOLANA_ERROR__JSON_RPC__SERVER_ERROR_SEND_TRANSACTION_PREFLIGHT_FAILURE) &&
            !isSolanaError(error.cause, SOLANA_ERROR__TRANSACTION_ERROR__ALREADY_PROCESSED)) ||
          isSolanaError(error, SOLANA_ERROR__JSON_RPC__SERVER_ERROR_TRANSACTION_SIGNATURE_VERIFICATION_FAILURE)) {
          return new BroadcastRejected({ message: 'Solana Devnet rejected the transfer before submission. Review a new transfer to try again.' })
        }
        return new BankingError({ message: 'Broadcast response unavailable.' })
      },
    }).pipe(Effect.timeoutOrElse({
      duration: '15 seconds',
      orElse: () => Effect.fail(new BankingError({ message: 'Broadcast response unavailable.' })),
    }))
  })

export const watchTransfer = (signature: Signature) => Effect.gen(function* () {
  const rpc = yield* SolanaRpc
  yield* verifyDevnet
  for (let attempt = 0; attempt < 12; attempt++) {
    const response = yield* rpcEffect('Confirmation is temporarily unavailable.', abortSignal =>
      rpc.getSignatureStatuses([signature], { searchTransactionHistory: true }).send({ abortSignal }))
    const status = response.value[0]
    if (status?.err) return 'failed' as const
    if (status?.confirmationStatus === 'confirmed' || status?.confirmationStatus === 'finalized') {
      return 'confirmed' as const
    }
    if (attempt < 11) yield* Effect.sleep('2 seconds')
  }
  return 'unknown' as const
})

export const checkTransferLifetime = (prepared: PreparedTransfer) => Effect.gen(function* () {
  const rpc = yield* SolanaRpc
  yield* verifyDevnet
  const height = yield* rpcEffect('Could not check whether this transfer is still valid.', abortSignal =>
    rpc.getBlockHeight({ commitment: 'confirmed' }).send({ abortSignal }))
  if (height > prepared.lifetime.lastValidBlockHeight) {
    return yield* new BankingError({ message: 'This transfer review has expired. Edit and review it again.' })
  }
})
