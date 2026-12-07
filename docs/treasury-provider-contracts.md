<div align="center">
  <img src="../apps/banking/public/ravfia-mark.png" width="48" alt="Ravfina telescope">
  <h1>Treasury provider contracts</h1>
  <p>Swap provider bindings without giving providers ownership of customer balances.</p>
  <a href="../apps/banking/package.json"><img alt="Stack: TypeScript and Effect" src="https://img.shields.io/badge/stack-TypeScript%20%2B%20Effect-24261b"></a>
  <a href="#phase-1-boundary"><img alt="Status: contracts only" src="https://img.shields.io/badge/status-contracts%20only-505446"></a>
  <a href="../LICENSE"><img alt="License: see repository license" src="https://img.shields.io/badge/license-see%20LICENSE-505446"></a>
</div>

## Phase 1 boundary

[`contracts.ts`](../apps/banking/src/treasury/contracts.ts) exports `BankProvider`, `SolanaTreasuryProvider`, `LiquidityBridge`, and `CardProvider`. Each exposes typed Effect operations for `health`, `execute`, `inspect`, `reconcile`, and `ingest`. `TreasuryProviders` is the injection boundary. This change adds contracts and tests, not a treasury ledger, dashboard, persistent audit-store implementation, live credentials, or live movement of funds.

To build a simulator or a live adapter, extend [`AbstractProvider`](../apps/banking/src/treasury/abstract-provider.server.ts) with the corresponding mutation, read and event types. Inject its `bind()` result after configuring the transport and audit store. The base rejects scope and key mismatches before dispatch, archives outbound evidence before issuing a mutation, and archives responses and authenticated webhook bodies before returning them. Adapters must use bounded network deadlines and map failures to sanitized `ProviderError`s. A timeout, cancellation, or missing post-dispatch record can leave an unknown outcome. Look up the original key before any retry.

<details><summary><b>Idempotency and reconciliation</b></summary>

- Reuse the same scoped key for the same intent and inputs. Reject changed inputs under the same key. The base validates the key and carries it through the transport and audit record; actual deduplication requires downstream support or durable dispatch receipts. A request audit record is evidence of an attempt, not proof of dispatch or settlement.
- Deduplicate verified callbacks in the ledger by provider, environment, tenant, and external event ID. Compare resource state and sequence before moving forward. Journal entries, holds, and reversal postings belong to the ledger, not providers.
- A bank payout may queue past cutoff and later return. On Solana, `confirmed` is not `finalized`; credit a deposit only when the required custody evidence is finalized. Track expired blockhashes and pending approvals independently. For off-ramp payouts, reconcile actual FBO credit before spending converted USD. A card authorization must reference a ledger hold; capture and release are separate operations.
- Use exact minor-unit strings, with cents for `USD_FIAT` and micro-USDC for `USDC_SOL`. Validate required precision, positive amounts, ownership, and environment at the adapter boundary. Never add the two assets as raw numbers.

</details>

<details><summary><b>Raw evidence handling</b></summary>

Store exact bytes only from permitted transaction surfaces. Do not capture transport auth headers, signing keys, PAN, CVV, or track data. Use tokenized card endpoints and reject bodies that cannot be archived safely. Production needs an encrypted, access-controlled, append-only audit store with a retention policy; raw bytes do not belong in app logs, dashboard previews, or client responses. Transport adapters must authenticate callback bytes and verify tenant binding before the base archives them. Treat repeated valid deliveries as separate audit evidence, never as additional ledger credits.

</details>

Run `npm --prefix apps/banking test` and `npm --prefix apps/banking run typecheck`.
