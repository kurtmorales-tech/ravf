<div align="center">
  <img src="apps/banking/public/ravfia-mark.png" alt="Ravfina telescope logo" width="96">
  <h1>Ravfina</h1>
  <p>Fixed-term SOL lending and a wallet workspace on Solana Devnet. 🎯</p>
  <a href="programs/ravf-lending/Cargo.toml"><img src="https://img.shields.io/badge/stack-Rust%20%2B%20Anchor-414532" alt="Stack: Rust and Anchor"></a>
  <a href="Cargo.toml"><img src="https://img.shields.io/badge/workspace-0.1.0-414532" alt="Workspace version: 0.1.0"></a>
  <a href="Anchor.toml"><img src="https://img.shields.io/badge/network-Solana%20Devnet-414532" alt="Network: Solana Devnet"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-414532" alt="License: MIT"></a>
</div>

## Try it

- [Open the Devnet app](https://ravf-devnet.anthonycabalo2.workers.dev/) to look up a loan or use a browser wallet with test SOL. Loan lookup does not require a wallet.
- [View the lending program on Solana Explorer](https://explorer.solana.com/address/Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD?cluster=devnet).
- Ravfina uses Devnet only. The web app can read loan balances and send ordinary wallet transfers; a wallet transfer does not repay a loan.

<details>
<summary><b>💸 How loans work</b></summary>

1. The lender opens a market and unpauses funding.
2. Both parties sign `fund_loan` with the principal, total due, due date, and loan ID. SOL goes directly to the borrower.
3. The borrower signs `repay_loan` with the payment and last observed balance. Repayments go to the recorded lender, even while funding is paused.

Amounts are in lamports. Loans are unsecured and accept late repayment. The on-chain loan account is the source of truth for the remaining balance.

</details>

<details>
<summary><b>🛠️ Build and test</b></summary>

Use Rust, Anchor 1.2.2, and the Solana SBF tools.

```sh
cargo check --workspace --locked
cargo test --workspace --locked
bash -n scripts/deploy-devnet.sh
cargo build-sbf --manifest-path programs/ravf-lending/Cargo.toml --arch v2 --tools-version v1.57 -- --locked
mkdir -p target/idl
anchor idl build --program-name ravf_lending --provider.cluster devnet --out target/idl/ravf_lending.json
```

Use the pinned `cargo build-sbf` command for the deployment binary; `anchor build` can sync program IDs from a local keypair and change the configured address. The binary is `target/deploy/ravf_lending.so`; the IDL is `target/idl/ravf_lending.json`.

</details>

<details>
<summary><b>🔎 Wallet history</b></summary>

The wallet can page through Devnet transactions, including associated token accounts, when its RPC provider supports `getTransactionsForAddress`. Set a public, browser-safe `VITE_SOLANA_RPC_URL` at build time to use another Devnet provider. Without support, the wallet shows recent address activity instead. Never put a secret key in this URL.

</details>

<details>
<summary><b>🚀 Deploy to Devnet</b></summary>

- Inject the funded Devnet wallet’s JSON as `SOLANA_DEVNET_KEYPAIR`. The local wallet file lives in the Git-ignored `.secrets/` directory.
- On first deploy, set `SOLANA_DEVNET_PROGRAM_KEYPAIR` to the program signer’s file path. Its address must match `declare_id!` and `Anchor.toml`. For upgrades, use the existing upgrade authority.
- If using Cloudflare Workers Builds, link `ravf-devnet` to the source repo and add the wallet JSON as a [build-time secret](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#environment-variables).
- [GitHub Actions](.github/workflows/devnet.yml) builds the locked SBF artifact and Cloudflare Worker on PRs. On `main` it checks the live program, deploys the Worker, and checks the hosted routes. In the `ravf-devnet-web` Actions environment, set `CLOUDFLARE_API_TOKEN` to an Individual Workers Editor token scoped to `ravf-devnet` and set `CLOUDFLARE_ACCOUNT_ID` as an environment variable.
- To upgrade changed SBF bytecode through Actions, run **RavF devnet** on `main` with **upgrade_program** enabled and configure `SOLANA_DEVNET_KEYPAIR` as an Actions secret. The wallet is never passed to Cloudflare. The job skips upgrades when the deployed bytecode already matches.

```sh
./scripts/deploy-devnet.sh
```

The script uses `https://api.devnet.solana.com` and cleans up temporary signer files on exit.

</details>

## Go deeper

| Topic | Reference |
| --- | --- |
| Project layout | [Project brief](AGENT.md) |
| Treasury integration | [Provider contracts](docs/treasury-provider-contracts.md) |
| Contributing and security | [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) |
