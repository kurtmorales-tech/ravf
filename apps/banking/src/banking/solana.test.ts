import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  address, blockhash, compileTransaction, createTransactionMessage, generateKeyPairSigner,
  getSignatureFromTransaction, getTransactionEncoder, pipe, setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash, signTransaction,
} from '@solana/kit'
import { Effect } from 'effect'
import { devnetGenesisHash, decodeTransfer, formatSol, verifySignedTransaction } from './solana.ts'

const payer = address('11111111111111111111111111111111')
const recipient = address('SysvarRent111111111111111111111111111111111')

test('broadcast distinguishes pre-submission rejection from uncertain delivery', async context => {
  const { bankingRuntime, broadcastTransfer } = await import('./solana.ts')
  const cases = [
    { error: { code: -32002, message: 'Simulation failed', data: { err: 'InsufficientFundsForFee', logs: [] } }, rejected: true },
    { error: { code: -32003, message: 'Signature verification failure' }, rejected: true },
    { error: { code: -32602, message: 'Invalid params' }, rejected: true },
    // AlreadyProcessed is evidence that the signature might have landed.
    { error: { code: -32002, message: 'Simulation failed', data: { err: 'AlreadyProcessed', logs: [] } }, rejected: false },
    { error: { code: -32002, message: 'Malformed preflight failure' }, rejected: false },
    { error: { code: -32603, message: 'Internal error' }, rejected: false },
    { httpStatus: 503, rejected: false },
    { httpStatus: 429, rejected: false },
    { transportFailure: true, rejected: false },
  ]
  let scenario = cases[0]
  const calls: string[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    calls.push(method)
    if (method === 'getGenesisHash') return Response.json({ jsonrpc: '2.0', id, result: devnetGenesisHash })
    assert.equal(method, 'sendTransaction')
    if (scenario.transportFailure) throw new TypeError('Response lost')
    if (scenario.httpStatus) return new Response('Unavailable', { status: scenario.httpStatus })
    return Response.json({ jsonrpc: '2.0', id, error: scenario.error })
  })
  for (scenario of cases) {
    calls.length = 0
    const outcome = await bankingRuntime.runPromise(Effect.result(
      broadcastTransfer('AQ==' as Parameters<typeof broadcastTransfer>[0]),
    ))
    assert.equal(outcome._tag, 'Failure')
    if (outcome._tag === 'Failure') {
      assert.equal(outcome.failure._tag, scenario.rejected ? 'BroadcastRejected' : 'BankingError', JSON.stringify(scenario))
    }
    assert.deepEqual(calls, ['getGenesisHash', 'sendTransaction'])
  }
})

test('a failed network check rejects the broadcast without submitting anything', async context => {
  const { bankingRuntime, broadcastTransfer } = await import('./solana.ts')
  const calls: string[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    calls.push(method)
    return Response.json({ jsonrpc: '2.0', id, result: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' })
  })
  const outcome = await bankingRuntime.runPromise(Effect.result(
    broadcastTransfer('AQ==' as Parameters<typeof broadcastTransfer>[0]),
  ))
  assert.equal(outcome._tag, 'Failure')
  if (outcome._tag === 'Failure') assert.equal(outcome.failure._tag, 'BroadcastRejected')
  assert.deepEqual(calls, ['getGenesisHash'])
})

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
      case 'getGenesisHash':
        result = devnetGenesisHash
        break
      case 'getBalance':
        result = { context: { slot: 1 }, value: 1_000_000_000 }
        break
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
        assert.equal(params[1].searchTransactionHistory, true)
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
  assert.deepEqual(calls, ['getGenesisHash', 'getLatestBlockhash', 'getFeeForMessage', 'getBalance', 'simulateTransaction'])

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
  assert.deepEqual(calls, ['getGenesisHash', 'getLatestBlockhash', 'getFeeForMessage', 'getBalance', 'simulateTransaction', 'getGenesisHash', 'sendTransaction', 'getGenesisHash', 'getSignatureStatuses'])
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
    if (method === 'getGenesisHash') return Response.json({ jsonrpc: '2.0', id, result: devnetGenesisHash })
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

test('wrong genesis blocks reads and transfer preparation before account access', async (context) => {
  const { bankingRuntime, prepareTransfer, readAccount, readLoan, readHistory } = await import('./solana.ts')
  const calls: string[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    calls.push(method)
    return Response.json({ jsonrpc: '2.0', id, result: '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp' })
  })
  for (const effect of [readAccount(payer).pipe(Effect.asVoid), readLoan(recipient).pipe(Effect.asVoid), readHistory(payer, 'desc').pipe(Effect.asVoid), prepareTransfer({ recipient, amount: '1' }, payer).pipe(Effect.asVoid)]) {
    const outcome = await bankingRuntime.runPromise(Effect.result(effect))
    assert.equal(outcome._tag, 'Failure')
    if (outcome._tag === 'Failure') assert.match(outcome.failure.message, /not Solana Devnet/)
  }
  assert.deepEqual(calls, ['getGenesisHash', 'getGenesisHash', 'getGenesisHash', 'getGenesisHash'])
})

test('balance preflight includes the network fee and rejects before simulation', async (context) => {
  const signer = await generateKeyPairSigner()
  const { bankingRuntime, prepareTransfer } = await import('./solana.ts')
  const calls: string[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    calls.push(method)
    const results: Record<string, unknown> = {
      getGenesisHash: devnetGenesisHash,
      getLatestBlockhash: { context: { slot: 1 }, value: { blockhash: payer, lastValidBlockHeight: 200 } },
      getFeeForMessage: { context: { slot: 1 }, value: 5000 },
      getBalance: { context: { slot: 1 }, value: 1_000_000_000 },
    }
    assert.ok(method in results)
    return Response.json({ jsonrpc: '2.0', id, result: results[method] })
  })
  const outcome = await bankingRuntime.runPromise(Effect.result(prepareTransfer({ recipient, amount: '1' }, signer.address)))
  assert.equal(outcome._tag, 'Failure')
  if (outcome._tag === 'Failure') assert.match(outcome.failure.message, /both the transfer and the network fee/)
  assert.deepEqual(calls, ['getGenesisHash', 'getLatestBlockhash', 'getFeeForMessage', 'getBalance'])
})

test('activity outage preserves the actual balance and exposes the activity error', async (context) => {
  const { bankingRuntime, readAccount } = await import('./solana.ts')
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    if (method === 'getSignaturesForAddress') return Response.json({ jsonrpc: '2.0', id, error: { code: -32000, message: 'Unavailable' } })
    const result = method === 'getGenesisHash' ? devnetGenesisHash : { context: { slot: 123 }, value: 42_000_000_001 }
    return Response.json({ jsonrpc: '2.0', id, result })
  })
  const snapshot = await bankingRuntime.runPromise(readAccount(payer))
  assert.equal(snapshot.balance, 42_000_000_001n)
  assert.equal(snapshot.slot, 123n)
  assert.equal(snapshot.activityError, 'Could not load your devnet activity.')
  assert.equal(snapshot.activity, undefined)
})

test('an expired blockhash prevents approval and a valid boundary remains usable', async (context) => {
  const { bankingRuntime, checkTransferLifetime } = await import('./solana.ts')
  let height = 200
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    assert.ok(['getGenesisHash', 'getBlockHeight'].includes(method))
    return Response.json({ jsonrpc: '2.0', id, result: method === 'getGenesisHash' ? devnetGenesisHash : height })
  })
  const prepared = { lifetime: { lastValidBlockHeight: 200n } } as Parameters<typeof checkTransferLifetime>[0]
  assert.equal((await bankingRuntime.runPromise(Effect.result(checkTransferLifetime(prepared))))._tag, 'Success')
  height = 201
  const expired = await bankingRuntime.runPromise(Effect.result(checkTransferLifetime(prepared)))
  assert.equal(expired._tag, 'Failure')
  if (expired._tag === 'Failure') assert.match(expired.failure.message, /review has expired/)
})

test('loan decoder rejects malformed lengths and impossible repayment fields', async () => {
  const { decodeLoan } = await import('./solana.ts')
  const data = Buffer.alloc(153)
  data.set([20, 195, 70, 117, 165, 227, 182, 1])
  data.writeBigUInt64LE(10n, 112)
  data.writeBigUInt64LE(11n, 120)
  data.writeBigUInt64LE(12n, 136)
  assert.equal(decodeLoan(data), null)
  data.writeBigUInt64LE(0n, 136)
  assert.ok(decodeLoan(data))
  assert.equal(decodeLoan(data.subarray(0, 152)), null)
  data.writeBigUInt64LE(9n, 120)
  assert.equal(decodeLoan(data), null)
})

test('wallet balance remains available when recent activity fails', async (context) => {
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    if (method === 'getGenesisHash') return Response.json({ jsonrpc: '2.0', id, result: devnetGenesisHash })
    if (method === 'getBalance') {
      return Response.json({ jsonrpc: '2.0', id, result: { context: { slot: 1 }, value: 2_000_000_000 } })
    }
    assert.equal(method, 'getSignaturesForAddress')
    return Response.json({ jsonrpc: '2.0', id, error: { code: -32000, message: 'Activity unavailable' } })
  })

  const { bankingRuntime, readAccount } = await import('./solana.ts')
  const snapshot = await bankingRuntime.runPromise(readAccount(payer))
  assert.equal(snapshot.balance, 2_000_000_000n)
  assert.equal(snapshot.balanceError, undefined)
  assert.equal(snapshot.activity, undefined)
  assert.equal(snapshot.activityError, 'Could not load your devnet activity.')
})

test('wallet history requests token accounts, cursor pages, and both sort orders', async (context) => {
  const requests: unknown[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method, params } = JSON.parse(String(init?.body))
    if (method === 'getGenesisHash') return Response.json({ jsonrpc: '2.0', id, result: devnetGenesisHash })
    assert.equal(method, 'getTransactionsForAddress')
    requests.push(params)
    return Response.json({ jsonrpc: '2.0', id, result: { data: [], paginationToken: requests.length === 1 ? '42:1' : null } })
  })

  const { bankingRuntime, readHistory } = await import('./solana.ts')
  const first = await bankingRuntime.runPromise(readHistory(payer, 'desc'))
  assert.equal(first.paginationToken, '42:1')
  const second = await bankingRuntime.runPromise(readHistory(payer, 'asc', first.paginationToken!))
  assert.equal(second.paginationToken, null)
  assert.deepEqual(requests, [
    [payer, { commitment: 'confirmed', filters: { tokenAccounts: 'all' }, limit: 20, sortOrder: 'desc', transactionDetails: 'signatures' }],
    [payer, { commitment: 'confirmed', filters: { tokenAccounts: 'all' }, limit: 20, sortOrder: 'asc', transactionDetails: 'signatures', paginationToken: '42:1' }],
  ])
})

test('recent address activity remains available when history RPC is unsupported', async (context) => {
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    if (method === 'getGenesisHash') return Response.json({ jsonrpc: '2.0', id, result: devnetGenesisHash })
    if (method === 'getTransactionsForAddress') {
      return Response.json({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } })
    }
    if (method === 'getBalance') {
      return Response.json({ jsonrpc: '2.0', id, result: { context: { slot: 1 }, value: 1_000_000_000 } })
    }
    assert.equal(method, 'getSignaturesForAddress')
    return Response.json({ jsonrpc: '2.0', id, result: [{ signature: 'test-signature', blockTime: null, err: null, confirmationStatus: 'confirmed', slot: 1 }] })
  })

  const { bankingRuntime, readAccount, readHistory } = await import('./solana.ts')
  const history = await bankingRuntime.runPromise(Effect.result(readHistory(payer, 'desc')))
  assert.equal(history._tag, 'Failure')
  const recent = await bankingRuntime.runPromise(readAccount(payer))
  assert.equal(recent.activity?.[0].signature, 'test-signature')
})

test('recent activity remains available when balance fails independently', async (context) => {
  const { bankingRuntime, readAccount } = await import('./solana.ts')
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method } = JSON.parse(String(init?.body))
    if (method === 'getGenesisHash') return Response.json({ jsonrpc: '2.0', id, result: devnetGenesisHash })
    if (method === 'getBalance') return Response.json({ jsonrpc: '2.0', id, error: { code: -32000, message: 'Balance unavailable' } })
    assert.equal(method, 'getSignaturesForAddress')
    return Response.json({ jsonrpc: '2.0', id, result: [] })
  })
  const snapshot = await bankingRuntime.runPromise(readAccount(payer))
  assert.equal(snapshot.balance, undefined)
  assert.equal(snapshot.slot, undefined)
  assert.equal(snapshot.balanceError, 'Could not load your devnet balance.')
  assert.deepEqual(snapshot.activity, [])
  assert.equal(snapshot.activityError, undefined)
})
