<div align="center">
  <img src="../../apps/banking/public/ravfia-mark.png" alt="Ravfina telescope mark" width="72">
  <h1>Ravfina documentation</h1>
  <p>Pre-launch · programmable lending on Solana</p>
  <a href="../../Cargo.toml"><img alt="Stack: Rust and Anchor" src="https://img.shields.io/badge/stack-Rust%20%2B%20Anchor-blue"></a>
  <a href="https://ravf-devnet.anthonycabalo2.workers.dev/"><img alt="Status: pre-launch" src="https://img.shields.io/badge/status-pre--launch-lightgrey"></a>
  <a href="../../LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</div>

Ravfina is building a shared loan record for businesses and their existing lenders. **Public lending is not open.** Ravfina is not accepting public loan applications or funding. Do not send money or financial documents.

## Available today

- The [public homepage](https://ravf-devnet.anthonycabalo2.workers.dev/) explains the project and its launch status.
- The separate [devnet workspace](https://ravf-devnet.anthonycabalo2.workers.dev/app) lets you look up an existing loan without a wallet. It also exposes development flows for funding, repayment, wallet activity, and Earn. The devnet workspace is for development and does not handle real funds. Use test assets only.
- The [lending program](Lending-Program.md) records unsecured, fixed-term native SOL loans. Its devnet program ID is `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`.

## Not available

- Real-funds borrowing, public loan applications, an insurance pool, an investor pool, and corporate cards are not offered. Planned features are described in the [roadmap](Roadmap.md), not guaranteed.
- Ravfina has not published a verified Solana SPL mint address for RVCN here. Do not rely on a ticker or a third-party listing to identify it.

## Help and reporting

- For ordinary bugs or documentation questions, use [GitHub Issues](https://github.com/kurtmorales-tech/ravf/issues). It is a public project tracker, not a loan application or private support inbox.
- For suspected vulnerabilities, follow the [security policy](../../SECURITY.md) and use [private vulnerability reporting](https://github.com/kurtmorales-tech/ravf/security/advisories/new). Never post private keys, seed phrases, identity documents, bank statements, or invoices in an issue or report.

## Go deeper

[How loans work](Lending-Program.md) · [Architecture](Architecture.md) · [Testing](Testing.md) · [Devnet deployment](Devnet-Deploy.md) · [Roadmap](Roadmap.md)
