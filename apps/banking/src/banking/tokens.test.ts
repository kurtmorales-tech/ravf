import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createTokenReader, decodeMint, formatTokenAmount, MAINNET_GENESIS, snapshotIsFresh,
  TOKEN_2022_PROGRAM, tokenDefinitions,
} from './tokens.ts'

function mintBytes({ decimals = 6, initialized = true, authority = false, supply = 1_000_000_000_000n } = {}) {
  const bytes = new Uint8Array(82)
  const data = new DataView(bytes.buffer)
  data.setBigUint64(36, supply, true)
  bytes[44] = decimals
  bytes[45] = Number(initialized)
  if (authority) data.setUint32(0, 1, true)
  return bytes
}

test('mint decoder preserves exact u64 amounts and authority meaning', () => {
  const result = decodeMint(mintBytes({ supply: 18_446_744_073_709_551_615n, decimals: 9 }))
  assert.equal(result.supply, '18,446,744,073.709551615')
  assert.equal(result.mintAuthority, null)
  assert.equal(result.freezeAuthority, null)
  assert.equal(decodeMint(mintBytes({ authority: true })).mintAuthority, '11111111111111111111111111111111')
  assert.equal(formatTokenAmount(1n, 6), '0.000001')
  assert.equal(formatTokenAmount(1n, 0), '1')
})

test('mint decoder rejects invalid layouts, initialization, authority options, and extension data', () => {
  assert.throws(() => decodeMint(new Uint8Array(81)), /layout/)
  assert.throws(() => decodeMint(new Uint8Array(355)), /layout/)
  assert.throws(() => decodeMint(mintBytes({ initialized: false })), /initialized/)
  const invalidAuthority = mintBytes()
  invalidAuthority[0] = 2
  assert.throws(() => decodeMint(invalidAuthority), /authority/)
  const extended = new Uint8Array(174)
  extended.set(mintBytes())
  extended[165] = 1
  const data = new DataView(extended.buffer)
  data.setUint16(166, 18, true)
  data.setUint16(168, 4, true)
  assert.deepEqual(decodeMint(extended).extensionTypes, [18])
  data.setUint16(168, 100, true)
  assert.throws(() => decodeMint(extended), /extension/)
})

test('a snapshot expires after one minute and rejects future timestamps', () => {
  const snapshot = { observedAt: 1000 } as Parameters<typeof snapshotIsFresh>[0]
  assert.equal(snapshotIsFresh(snapshot, 60_999), true)
  assert.equal(snapshotIsFresh(snapshot, 61_000), false)
  assert.equal(snapshotIsFresh(snapshot, 999), false)
  assert.equal(snapshotIsFresh(undefined), false)
})

test('token reader checks mainnet and ownership before publishing finalized mint data', async context => {
  let genesis = MAINNET_GENESIS
  let owner = String(TOKEN_2022_PROGRAM)
  let exists = true
  const calls: string[] = []
  context.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const { id, method, params } = JSON.parse(String(init?.body))
    calls.push(method)
    let result: unknown
    if (method === 'getGenesisHash') result = genesis
    else if (method === 'getAccountInfo') {
      assert.equal(params[0], tokenDefinitions.RVCN.address)
      assert.equal(params[1].commitment ?? 'finalized', 'finalized')
      result = { context: { slot: 42 }, value: exists ? {
        owner, executable: false, lamports: 1, rentEpoch: 0, space: 82,
        data: [Buffer.from(mintBytes()).toString('base64'), 'base64'],
      } : null }
    } else if (method === 'getSignaturesForAddress') {
      assert.equal(params[1].commitment ?? 'finalized', 'finalized')
      result = [{ signature: '1'.repeat(64), slot: 42, blockTime: 1_700_000_000, err: null, memo: null, confirmationStatus: 'finalized' }]
    } else throw new Error(method)
    return new Response(JSON.stringify({ jsonrpc: '2.0', id, result }), { headers: { 'Content-Type': 'application/json' } })
  })
  const reader = createTokenReader()
  const signal = new AbortController().signal
  const snapshot = await reader.snapshot('RVCN', signal)
  assert.equal(snapshot.supply, '1,000,000')
  assert.equal(snapshot.slot, '42')
  const activity = await reader.activity('RVCN', signal)
  assert.equal(activity[0].succeeded, true)
  assert.equal(activity[0].time, 1_700_000_000_000)
  genesis = 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1'
  await assert.rejects(reader.snapshot('RVCN', signal), /mainnet/)
  assert.equal(calls.at(-1), 'getGenesisHash')
  genesis = MAINNET_GENESIS
  owner = '11111111111111111111111111111111'
  await assert.rejects(reader.snapshot('RVCN', signal), /Token-2022/)
  owner = String(TOKEN_2022_PROGRAM)
  exists = false
  await assert.rejects(reader.snapshot('RVCN', signal), /could not be found/)
})
