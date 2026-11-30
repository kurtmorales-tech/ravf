import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Effect } from 'effect'
import { AbstractProvider } from './abstract-provider.server.ts'
import type { AuditRecord, AuditStore, MutationContext, ProviderError } from './contracts.ts'

const ctx: MutationContext = { tenantId: 'tenant-1', correlationId: 'ledger-1', idempotencyKey: 'deposit-1', environment: 'sandbox' }
const raw = (body: string) => ({ body: new TextEncoder().encode(body), contentType: 'application/json' })
const auditError: ProviderError = { code: 'unavailable', message: 'Audit unavailable', retry: 'safe' }

class TestProvider extends AbstractProvider<{ deposit: { input: { reference: string }; output: { reference: string } } }> {
  exchanges = 0
  constructor(audit: AuditStore) { super('test-bank', 'sandbox', audit) }
  protected prepare<K extends 'deposit'>(_method: K, input: { reference: string }) {
    return Effect.succeed({
      request: raw(JSON.stringify(input)),
      send: Effect.sync(() => {
        this.exchanges++
        return { raw: raw('{ "settlement": "123" }'), outcome: { ok: true as const, value: input } }
      }),
    })
  }
  protected probe() { return Effect.succeed({ connection: 'connected' as const, availability: 'healthy' as const, dependencies: [] }) }
  protected verifyEvent() {
    return Effect.succeed({ id: 'event-1', resourceId: 'tx-1', type: 'transfer.updated', phase: 'settled' as const, occurredAt: '2026-11-30T00:00:00Z' })
  }
}

test('archives the original request and response before returning a mutation result', async () => {
  const records: AuditRecord[] = []
  const adapter = new TestProvider({ append: record => Effect.sync(() => { records.push(record) }) }).bind()
  assert.deepEqual(await Effect.runPromise(adapter.execute('deposit', { reference: 'tx-1' }, ctx)), { reference: 'tx-1' })
  assert.deepEqual(records.map(r => r.stage), ['request', 'response'])
  assert.equal(records[0].attemptId, records[1].attemptId)
  const response = records[1]
  assert.ok(response.stage === 'response')
  assert.equal(response.idempotencyKey, ctx.idempotencyKey)
  assert.equal(new TextDecoder().decode(records[1].payload?.body), '{ "settlement": "123" }')
})

test('never dispatches if request evidence cannot be stored or environment does not match', async () => {
  const service = new TestProvider({ append: () => Effect.fail(auditError) })
  const adapter = service.bind()
  await assert.rejects(Effect.runPromise(adapter.execute('deposit', { reference: 'tx' }, ctx)))
  await assert.rejects(Effect.runPromise(adapter.execute('deposit', { reference: 'tx' }, { ...ctx, environment: 'production' })))
  assert.equal(service.exchanges, 0)
})

test('reports an ambiguous outcome when post-dispatch evidence cannot be stored', async () => {
  const service = new TestProvider({ append: record => record.stage === 'response' ? Effect.fail(auditError) : Effect.void })
  const result = await Effect.runPromise(service.bind().execute('deposit', { reference: 'tx' }, ctx).pipe(Effect.flip))
  assert.equal(result.retry, 'reconcile-first')
  assert.equal(service.exchanges, 1)
})

test('archives verified webhook bytes with event ID before returning the normalized event', async () => {
  const records: AuditRecord[] = []
  const adapter = new TestProvider({ append: record => Effect.sync(() => { records.push(record) }) }).bind()
  const event = await Effect.runPromise(adapter.ingest({ payload: raw('{ "event": 1 }'), headers: {} }, ctx))
  assert.equal(event.id, 'event-1')
  const webhook = records[0]
  assert.ok(webhook.stage === 'webhook')
  assert.equal(webhook.externalEventId, event.id)
  assert.equal(Object.hasOwn(webhook, 'headers'), false)
  assert.equal(new TextDecoder().decode(records[0].payload?.body), '{ "event": 1 }')
})

test('rejects empty mutation keys before preparing a transport attempt', async () => {
  const records: AuditRecord[] = []
  const service = new TestProvider({ append: record => Effect.sync(() => { records.push(record) }) })
  const error = await Effect.runPromise(Effect.flip(service.bind().execute('deposit', { reference: 'tx' }, { ...ctx, idempotencyKey: ' ' })))
  assert.equal(error.code, 'invalid-input')
  assert.equal(service.exchanges, 0)
  assert.equal(records.length, 0)
})

test('health checks include a standard scope and measurement time', async () => {
  const adapter = new TestProvider({ append: () => Effect.void }).bind()
  const health = await Effect.runPromise(adapter.health(ctx))
  assert.equal(health.provider, 'test-bank')
  assert.equal(health.environment, 'sandbox')
  assert.equal(health.connection, 'connected')
  assert.ok(Number.isFinite(Date.parse(health.checkedAt)))
})
