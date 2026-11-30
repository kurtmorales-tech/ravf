import { Effect, Result } from 'effect'
import type {
  AuditStore, Environment, IncomingEvent, MutationContext, MutationEvidence, OperationMap, ProbeResult,
  Provider, ProviderEffect, ProviderError, RawPayload, ReadContext, VerifiedEvent,
} from './contracts.ts'

export type ExchangeResult<T> = {
  raw: RawPayload;
  outcome: { ok: true; value: T } | { ok: false; error: ProviderError };
}
export type PreparedMutation<T> = {
  request: RawPayload;
  /** A lazy transport effect; use the same idempotency key at the provider or in a durable dispatch receipt. */
  send: ProviderEffect<ExchangeResult<T>>;
}

const invalid = (message: string): ProviderError => ({ code: 'invalid-input', retry: 'never', message })
const auditUnavailable: ProviderError = { code: 'audit-unavailable', retry: 'safe', message: 'Reconciliation evidence could not be archived.' }
const unknownOutcome: ProviderError = { code: 'outcome-unknown', retry: 'reconcile-first', message: 'Dispatch outcome is unknown. Reconcile before retrying.' }
const copyPayload = (payload: RawPayload): RawPayload => ({ contentType: payload.contentType, body: new Uint8Array(payload.body) })

export abstract class AbstractProvider<Mutations extends OperationMap<Mutations>, Reads extends OperationMap<Reads> = Record<never, never>, Event extends VerifiedEvent = VerifiedEvent> {
  readonly #provider: string
  readonly #environment: Environment
  readonly #audit: AuditStore

  protected constructor(provider: string, environment: Environment, audit: AuditStore) {
    this.#provider = provider
    this.#environment = environment
    this.#audit = audit
  }

  /** Inject this facade, not the transport implementation. The facade owns all audit gates. */
  bind(): Provider<Mutations, Reads, Event> {
    return Object.freeze<Provider<Mutations, Reads, Event>>({
      execute: (operation, input, context) => this.#execute(operation, input, context),
      reconcile: (operation, context) => this.#validateMutation(context).pipe(Effect.flatMap(() => this.findMutation(operation, context))),
      health: context => Effect.gen({ self: this }, function* () {
        yield* this.#validate(context)
        const result = yield* this.probe(context)
        return { ...result, provider: this.#provider, environment: this.#environment, checkedAt: new Date().toISOString() }
      }),
      inspect: (operation, input, context) => this.#validate(context).pipe(Effect.flatMap(() => this.read(operation, input, context))),
      ingest: (event, context) => this.#ingest(event, context),
    })
  }

  /** Serialize and validate without I/O; attach auth outside the auditable transaction body. */
  protected abstract prepare<K extends keyof Mutations & string>(
    operation: K, input: Mutations[K]['input'], context: MutationContext,
  ): ProviderEffect<PreparedMutation<Mutations[K]['output']>>
  protected abstract probe(context: ReadContext): ProviderEffect<ProbeResult>
  /** Authenticate the exact original bytes and verify tenant/resource ownership before returning. */
  protected abstract verifyEvent(event: IncomingEvent, context: ReadContext): ProviderEffect<Event>
  protected read<K extends keyof Reads & string>(_operation: K, _input: Reads[K]['input'], _context: ReadContext): ProviderEffect<Reads[K]['output']> {
    return Effect.fail(invalid('Read operation is not implemented.'))
  }

  protected findMutation<K extends keyof Mutations & string>(_operation: K, _context: MutationContext): ProviderEffect<MutationEvidence<Mutations[K]['output']>> {
    return Effect.succeed({ status: 'indeterminate' })
  }

  #validateMutation(context: MutationContext): ProviderEffect<void> {
    return this.#validate(context).pipe(Effect.flatMap(() =>
      typeof context.idempotencyKey === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(context.idempotencyKey)
        ? Effect.void : Effect.fail(invalid('A valid idempotency key is required.'))))
  }

  #validate(context: ReadContext): ProviderEffect<void> {
    return typeof context.tenantId !== 'string' || !context.tenantId.trim() ||
      typeof context.correlationId !== 'string' || !context.correlationId.trim() || context.environment !== this.#environment
      ? Effect.fail(invalid('Invalid provider scope.')) : Effect.void
  }

  #metadata(context: ReadContext) {
    return {
      tenantId: context.tenantId, correlationId: context.correlationId, environment: this.#environment,
      provider: this.#provider, attemptId: crypto.randomUUID(), recordedAt: new Date().toISOString(),
    }
  }

  #execute<K extends keyof Mutations & string>(operation: K, input: Mutations[K]['input'], context: MutationContext): ProviderEffect<Mutations[K]['output']> {
    return Effect.gen({ self: this }, function* () {
      yield* this.#validateMutation(context)
      const { request, send } = yield* this.prepare(operation, input, context)
      const meta = { ...this.#metadata(context), operation, idempotencyKey: context.idempotencyKey }
      yield* this.#audit.append({ ...meta, stage: 'request', payload: copyPayload(request) }).pipe(Effect.mapError(() => auditUnavailable))
      // Never interrupt between receiving a transport result and archiving it. A cancelled transport
      // still leaves an unmatched request that the reconciliation worker can treat as unknown.
      return yield* Effect.uninterruptibleMask(restore => Effect.gen({ self: this }, function* () {
        const exchange = yield* restore(send).pipe(Effect.result)
        const evidence = { ...meta, recordedAt: new Date().toISOString() }
        if (Result.isFailure(exchange)) {
          yield* this.#audit.append({ ...evidence, stage: 'unknown' }).pipe(Effect.mapError(() => unknownOutcome))
          return yield* Effect.fail(unknownOutcome)
        }
        const { raw, outcome } = exchange.success
        yield* this.#audit.append({ ...evidence, stage: 'response', payload: copyPayload(raw) }).pipe(Effect.mapError(() => unknownOutcome))
        return outcome.ok ? outcome.value : yield* Effect.fail(outcome.error)
      }))
    })
  }

  #ingest(event: IncomingEvent, context: ReadContext): ProviderEffect<Event> {
    return Effect.gen({ self: this }, function* () {
      yield* this.#validate(context)
      const payload = copyPayload(event.payload)
      const verified = yield* this.verifyEvent({ payload: copyPayload(payload), headers: { ...event.headers } }, context)
      yield* this.#audit.append({ ...this.#metadata(context), stage: 'webhook', externalEventId: verified.id, payload })
        .pipe(Effect.mapError(() => auditUnavailable))
      return verified
    })
  }
}
