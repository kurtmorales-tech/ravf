import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  address, blockhash, compileTransaction, createTransactionMessage, generateKeyPairSigner,
  getTransactionEncoder, pipe, setTransactionMessageFeePayer, setTransactionMessageLifetimeUsingBlockhash,
  signTransaction,
} from '@solana/kit'
import {
  EarnApiError, decodeUsdcAmount, fetchEarnPositions, formatUsdc, isCompletedOperation,
  isTerminalOperation, nextActionForSubmit, pollEarnOperation, prepareEarnDeposit,
  submitEarnOperation,
} from './earn.ts'

const owner = address('11111111111111111111111111111111')

test('USDC decimal inputs convert to exact smallest units', () => {
  assert.equal(decodeUsdcAmount('12.000001'), 12_000_001n)
  assert.equal(decodeUsdcAmount('1'), 1_000_000n)
  assert.equal(formatUsdc(12_000_001n), '12.000001')
  assert.equal(formatUsdc(100_000_000n), '100')
  for (const bad of ['0', '0.0', '-1', '1e3', '0.0000001', 'abc', '']) {
    assert.throws(() => decodeUsdcAmount(bad), EarnApiError)
  }
})

test('operation status helpers treat only SDP terminal states as final', () => {
  assert.equal(isTerminalOperation({ id: 'op', status: 'completed' }), true)
  assert.equal(isTerminalOperation({ id: 'op', status: 'Failed' }), true)
  assert.equal(isTerminalOperation({ id: 'op', status: 'pending' }), false)
  assert.equal(isTerminalOperation({ id: 'op' }), false)
  assert.equal(isCompletedOperation({ id: 'op', status: 'completed' }), true)
  assert.equal(isCompletedOperation({ id: 'op', status: 'failed' }), false)
})

test('next action extraction decodes the exact transaction SDP returned', async () => {
  const signer = await generateKeyPairSigner()
  const transaction = pipe(
    createTransactionMessage({ version: 0 }),
    message => setTransactionMessageFeePayer(signer.address, message),
    message => setTransactionMessageLifetimeUsingBlockhash({
      blockhash: blockhash(owner), lastValidBlockHeight: 200n,
    }, message),
    compileTransaction,
  )
  const wire = Buffer.from(getTransactionEncoder().encode(transaction)).toString('base64')
  const extracted = nextActionForSubmit({
    id: 'op-1',
    nextAction: { type: 'sign_transaction', transaction: wire, actionId: 'act-1', version: 3 },
  })
  assert.equal(extracted.actionId, 'act-1')
  assert.equal(extracted.version, 3)
  assert.deepEqual(Buffer.from(extracted.transactionBytes).toString('base64'), wire)
  assert.deepEqual(extracted.transaction.messageBytes, transaction.messageBytes)

  // The signed form of the same message still carries the reviewed bytes, so
  // the site's verifySignedTransaction pattern applies unchanged.
  const signed = await signTransaction([signer.keyPair], transaction)
  assert.ok(Buffer.from(getTransactionEncoder().encode(signed)).length > 0)

  assert.throws(() => nextActionForSubmit({ id: 'op-2' }), EarnApiError)
  assert.throws(() => nextActionForSubmit({
    id: 'op-3',
    nextAction: { transaction: 'not-base64!!', actionId: 'a', version: 1 },
  }), EarnApiError)
  assert.throws(() => nextActionForSubmit({
    id: 'op-4',
    nextAction: { transaction: wire },
  }), EarnApiError)
})

test('earn client sends the deposit prepare and reads positions through the Worker', async (context) => {
  const requests: { url: string; init?: RequestInit }[] = []
  context.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    requests.push({ url, init })
    if (url.endsWith('/earn/deposit')) {
      return Response.json({
        operation: { id: 'op-9', status: 'prepared', nextAction: { type: 'sign_transaction' } },
        idempotencyKey: 'key-9',
      })
    }
    if (url.includes('/earn/positions?owner=')) {
      return Response.json({ positions: [{ id: 'pos-1', strategyId: 'earn_strategy_x' }] })
    }
    throw new Error(`Unexpected URL ${url}`)
  })

  const prepared = await prepareEarnDeposit({
    ownerAddress: owner,
    amount: { mint: 'mint-x', value: '2500000' },
  })
  assert.equal(prepared.operation.id, 'op-9')
  assert.equal(prepared.idempotencyKey, 'key-9')
  const sent = JSON.parse(String(requests[0].init?.body))
  assert.deepEqual(sent, { ownerAddress: owner, amount: { mint: 'mint-x', value: '2500000' } })

  const positions = await fetchEarnPositions(owner)
  assert.equal(positions.length, 1)
  assert.equal(positions[0].id, 'pos-1')
  assert.ok(requests[1].url.endsWith(`/earn/positions?owner=${owner}`))
})

test('earn client maps the missing-key Worker error to a setup message', async (context) => {
  context.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'SDP_API_KEY binding is not configured on this Worker.' }, { status: 500 }))
  await assert.rejects(
    fetchEarnPositions(owner),
    (error: unknown) => error instanceof EarnApiError && /not configured yet/.test(error.message),
  )
})

test('polling follows an operation until it completes', async (context) => {
  let reads = 0
  context.mock.method(globalThis, 'fetch', async () => {
    reads += 1
    return Response.json({
      operation: { id: 'op-7', status: reads < 3 ? 'processing' : 'completed' },
    })
  })
  const updates: string[] = []
  const final = await pollEarnOperation('op-7', operation => updates.push(String(operation.status)), 5, 1)
  assert.equal(final.status, 'completed')
  assert.deepEqual(updates, ['processing', 'processing', 'completed'])
  assert.equal(reads, 3)
})

test('submit sends the reviewed action and omits an empty idempotency key', async (context) => {
  const bodies: unknown[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)))
    return Response.json({ operation: { id: 'op-9', status: 'processing' } })
  })
  const submitted = await submitEarnOperation({
    operationId: 'op-9', actionId: 'act-1', version: 3, idempotencyKey: 'key-9', signedTransaction: 'dGVzdA==',
  })
  assert.equal(submitted.status, 'processing')
  assert.deepEqual(bodies[0], {
    operationId: 'op-9', actionId: 'act-1', version: 3, signedTransaction: 'dGVzdA==', idempotencyKey: 'key-9',
  })
  await submitEarnOperation({ operationId: 'op-9', actionId: 'act-1', version: 3, idempotencyKey: '' })
  assert.deepEqual(bodies[1], { operationId: 'op-9', actionId: 'act-1', version: 3 })
})

test('next action gate rejects non-signing steps and co-signer transactions', async () => {
  const signer = await generateKeyPairSigner()
  const other = await generateKeyPairSigner()
  const makeWire = (feePayer: typeof signer) => Buffer.from(getTransactionEncoder().encode(pipe(
    createTransactionMessage({ version: 0 }),
    message => setTransactionMessageFeePayer(feePayer.address, message),
    message => setTransactionMessageLifetimeUsingBlockhash({
      blockhash: blockhash(owner), lastValidBlockHeight: 200n,
    }, message),
    compileTransaction,
  ))).toString('base64')

  const ownWire = makeWire(signer)
  const accepted = nextActionForSubmit({
    id: 'op-1',
    nextAction: { type: 'sign_transaction', transaction: ownWire, actionId: 'a', version: 1 },
  }, signer.address)
  assert.equal(accepted.actionId, 'a')

  // A transaction whose fee payer is someone else needs that co-signer.
  assert.throws(() => nextActionForSubmit({
    id: 'op-2',
    nextAction: { type: 'sign_transaction', transaction: makeWire(other), actionId: 'a', version: 1 },
  }, signer.address), /co-signer/)

  for (const type of ['select_option', 'sign_in_provider', 'refresh']) {
    assert.throws(() => nextActionForSubmit({
      id: 'op-3',
      nextAction: { type, transaction: ownWire, actionId: 'a', version: 1 },
    }, signer.address), EarnApiError)
  }
})
