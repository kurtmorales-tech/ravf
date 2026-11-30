import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  address, blockhash, compileTransaction, createTransactionMessage, generateKeyPairSigner,
  getSignatureFromTransaction, getTransactionEncoder, pipe, setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash, signTransaction,
} from '@solana/kit'
import { Effect } from 'effect'
import { decodeTransfer, formatSol, verifySignedTransaction } from './solana.ts'

const payer = address('11111111111111111111111111111111')
const recipient = address('SysvarRent111111111111111111111111111111111')

test('SOL decimal inputs convert to exact lamports', async () => {
  const result = await Effect.runPromise(decodeTransfer({ recipient, amount: '12.000000001' }, payer))
  assert.equal(result.amount, 12_000_000_001n)
  assert.equal(formatSol(result.amount), '12.000000001')
  assert.equal(formatSol(100_000_000_000_000_000n), '100,000,000')
})

test('rejects self-transfers, invalid addresses, and invalid amounts', async () => {
  for (const [to, amount] of [[payer, '1'], ['bad!', '1'], [recipient, '0'], [recipient, '-1'], [recipient, '0.0000000001'], [recipient, '1e3']]) {
    assert.equal((await Effect.runPromise(Effect.result(decodeTransfer({ recipient: to, amount }, payer))))._tag, 'Failure')
  }
})

test('wallet signature must cover the reviewed transaction message', async () => {
  const signer = await generateKeyPairSigner()
  const makeTransaction = (hash: string) => pipe(
    createTransactionMessage({ version: 0 }),
    message => setTransactionMessageFeePayer(signer.address, message),
    message => setTransactionMessageLifetimeUsingBlockhash({
      blockhash: blockhash(hash), lastValidBlockHeight: 200n,
    }, message),
    compileTransaction,
  )
  const reviewed = makeTransaction(payer)
  const signed = await signTransaction([signer.keyPair], reviewed)
  const bytes = Uint8Array.from(getTransactionEncoder().encode(signed))
  const approved = await Effect.runPromise(verifySignedTransaction(reviewed, bytes, signer.address))
  assert.equal(approved.signature, getSignatureFromTransaction(signed))

  const changed = await signTransaction([signer.keyPair], makeTransaction(recipient))
  const changedBytes = Uint8Array.from(getTransactionEncoder().encode(changed))
  const forgedBytes = bytes.slice()
  forgedBytes[1] ^= 1
  for (const candidate of [changedBytes, forgedBytes]) {
    assert.equal((await Effect.runPromise(Effect.result(
      verifySignedTransaction(reviewed, candidate, signer.address),
    )))._tag, 'Failure')
  }
})

test('devnet workflow prepares, broadcasts, and confirms the same transaction', async (context) => {
  const signer = await generateKeyPairSigner()
  const calls: string[] = []
  let rejectSimulation = false
  let expectedWire: string | undefined
  let expectedSignature: string | undefined
  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://api.devnet.solana.com')
    const { id, method, params } = JSON.parse(String(init?.body))
    calls.push(method)
    let result: unknown
    switch (method) {
      case 'getLatestBlockhash':
        result = { context: { slot: 1 }, value: { blockhash: payer, lastValidBlockHeight: 200 } }
        break
      case 'getFeeForMessage':
        result = { context: { slot: 1 }, value: 5000 }
        break
      case 'simulateTransaction':
        assert.equal(params[1].sigVerify, false)
        result = { context: { slot: 1 }, value: { err: rejectSimulation ? 'InsufficientFundsForFee' : null, logs: [] } }
        break
      case 'sendTransaction':
        assert.equal(params[0], expectedWire)
        result = expectedSignature
        break
      case 'getSignatureStatuses':
        assert.deepEqual(params[0], [expectedSignature])
        result = { context: { slot: 1 }, value: [{ slot: 1, confirmationStatus: 'confirmed', err: null }] }
        break
      default:
        throw new Error(`Unexpected RPC method ${method}`)
    }
    return Response.json({ jsonrpc: '2.0', id, result })
  })

  const { bankingRuntime, broadcastTransfer, prepareTransfer, watchTransfer } = await import('./solana.ts')
  const input = { recipient, amount: '0.123456789' }

  rejectSimulation = true
  const rejected = await bankingRuntime.runPromise(Effect.result(prepareTransfer(input, signer.address)))
  assert.equal(rejected._tag, 'Failure')
  assert.deepEqual(calls, ['getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction'])

  rejectSimulation = false
  calls.length = 0
  const prepared = await bankingRuntime.runPromise(prepareTransfer(input, signer.address))
  assert.equal(prepared.amount, 123456789n)
  assert.equal(prepared.fee, 5000n)
  const signed = await signTransaction([signer.keyPair], prepared.transaction)
  const bytes = Uint8Array.from(getTransactionEncoder().encode(signed))
  const verified = await Effect.runPromise(verifySignedTransaction(prepared.transaction, bytes, signer.address))
  expectedWire = Buffer.from(bytes).toString('base64')
  expectedSignature = verified.signature
  assert.equal(await bankingRuntime.runPromise(broadcastTransfer(verified.wire)), expectedSignature)
  assert.equal(await bankingRuntime.runPromise(watchTransfer(verified.signature)), 'confirmed')
  assert.deepEqual(calls, ['getLatestBlockhash', 'getFeeForMessage', 'simulateTransaction', 'sendTransaction', 'getSignatureStatuses'])
})

test('loan lookup reads only RavF loan accounts and preserves exact lamports', async (context) => {
  const { bankingRuntime, programAddress, readLoan } = await import('./solana.ts')
  const data = Buffer.alloc(153)
  data.set([20, 195, 70, 117, 165, 227, 182, 1])
  data.writeBigUInt64LE(10_000_000_001n, 112)
  data.writeBigUInt64LE(11_000_000_001n, 120)
  data.writeBigInt64LE(1_800_000_000n, 128)
  data.writeBigUInt64LE(2_000_000_001n, 136)
  let owner: string = programAddress
  let exists = true

  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(String(input), 'https://api.devnet.solana.com')
    const { id, method, params } = JSON.parse(String(init?.body))
    assert.equal(method, 'getAccountInfo')
    assert.equal(params[0], recipient)
    const value = exists ? { data: [data.toString('base64'), 'base64'], owner, executable: false, lamports: 1000, rentEpoch: 0 } : null
    return Response.json({ jsonrpc: '2.0', id, result: { context: { slot: 1 }, value } })
  })

  const lookup = () => bankingRuntime.runPromise(readLoan(recipient))
  assert.deepEqual(await lookup(), {
    principal: 10_000_000_001n,
    totalDue: 11_000_000_001n,
    dueAt: 1_800_000_000n,
    outstanding: 2_000_000_001n,
  })
  owner = payer
  assert.equal(await lookup(), null)
  owner = programAddress
  data[0] = 0
  assert.equal(await lookup(), null)
  exists = false
  assert.equal(await lookup(), null)
})
