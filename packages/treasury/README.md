<div align="center">
  <h1>Ravfia treasury contracts</h1>
  <p>Effect contracts for Ravfia's bank, card, Solana, and liquidity providers.</p>
  <a href="https://github.com/kurtmorales-tech/ravf"><img alt="Stack: TypeScript and Effect" src="https://img.shields.io/badge/stack-TypeScript%20%2B%20Effect-414532"></a>
  <a href="https://www.npmjs.com/package/@ravf/treasury"><img alt="npm package details" src="https://img.shields.io/npm/v/@ravf/treasury"></a>
  <a href="https://github.com/kurtmorales-tech/ravf/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-414532"></a>
</div>

The package defines adapter boundaries only. It does not include a ledger, a simulator, live provider connections, or an audit-store implementation.

- `@ravf/treasury` exports the contracts and lifecycle values.
- `@ravf/treasury/server` exports `AbstractProvider` and the mutation transport types. Keep this entry point on the server.

This is an ECMAScript module package for Node.js 22.12 or later with Effect 4.1 as a peer dependency. Read the [provider integration guide](https://github.com/kurtmorales-tech/ravf/blob/main/docs/treasury-provider-contracts.md) for audit, reconciliation, and idempotency requirements.
