<div align="center">
  <img src="apps/banking/public/ravfia-mark.png" alt="Ravfia telescope logo" width="64">
  <h1>Ravfia changelog</h1>
  <p>Changes to the Solana Devnet lending program and web app.</p>
  <a href="Cargo.toml"><img alt="Stack: Rust and Anchor" src="https://img.shields.io/badge/stack-Rust%20%2B%20Anchor-414532"></a>
  <a href="https://github.com/kurtmorales-tech/ravf/releases"><img alt="Status: see GitHub Releases" src="https://img.shields.io/badge/status-GitHub%20Releases-414532"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-414532"></a>
</div>

## Unreleased

- Added typed Effect contracts for Bank, Card, Solana Treasury, and Liquidity Bridge providers, including idempotency keys and audit records for reconciliation. These contracts do not connect to live providers or move funds.
- Added a dedicated accessibility issue form, expanded the accessibility statement, and added review checks for keyboard, screen reader, zoom, and automated scanning.
- Added a local quickstart and links to the Rust program, web app, and treasury contracts.
- Added build recipes for the `@ravf/treasury` npm package and the Ravfia Devnet Docker image. See the [release packaging guide](docs/release-packaging.md).
