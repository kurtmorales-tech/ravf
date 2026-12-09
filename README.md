<div align="center">
  <img src="apps/banking/public/ravfia-mark.png" alt="Ravfina telescope logo" width="96">
  <h1>Ravfina</h1>
  <p>Fixed-term SOL loans on Solana devnet. Watch the balance hit zero. 🎯</p>
  <a href="Cargo.toml"><img alt="Stack: Rust and Anchor" src="https://img.shields.io/badge/stack-Rust%20%2B%20Anchor-blue"></a>
  <a href="Anchor.toml"><img alt="Anchor 1.2.2" src="https://img.shields.io/badge/Anchor-1.2.2-blue"></a>
  <a href="https://ravf-devnet.anthonycabalo2.workers.dev"><img alt="Network: Solana devnet" src="https://img.shields.io/badge/network-Solana%20devnet-green"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/kurtmorales-tech/ravf"></a>
</div>

**[Ravfina is pre-launch](https://ravf-devnet.anthonycabalo2.workers.dev)**. Public lending is not open. Use the separate **[devnet workspace](https://ravf-devnet.anthonycabalo2.workers.dev/app)** to look up loans, connect a wallet, or browse the developer guide. Use test SOL only in the workspace.

<details>
<summary>💸 How loans work</summary>

1. The lender opens a market and unpauses funding.
2. Both parties sign `fund_loan` with the principal, total due, due date, and loan ID. SOL goes directly to the borrower.
3. The borrower signs `repay_loan` with the payment and last observed balance. Repayments go to the recorded lender, even while funding is paused.

Amounts are in lamports. Loans are unsecured and accept late repayment.

</details>

<details>
<summary>🛠️ Build and test</summary>

Use Rust, Anchor 1.2.2, and the Solana SBF tools.

```sh
cargo check --workspace --locked
cargo test --workspace --locked
bash -n scripts/deploy-devnet.sh
cargo build-sbf --manifest-path programs/ravf-lending/Cargo.toml --arch v2 --tools-version v1.57
mkdir -p target/idl
anchor idl build --program-name ravf_lending --provider.cluster devnet --out target/idl/ravf_lending.json
```

Find the program in `target/deploy/ravf_lending.so` and the IDL in `target/idl/ravf_lending.json`.

</details>

<details>
<summary>🔎 Wallet history</summary>

The wallet can page through Devnet transactions, including associated token accounts, when its RPC provider supports `getTransactionsForAddress`. Set a public, browser-safe `VITE_SOLANA_RPC_URL` at build time to use another Devnet provider. Without support, the wallet shows recent address activity instead. Never put a secret key in this URL.

</details>

<details>
<summary>🚀 Deploy to devnet</summary>

- Inject the funded devnet wallet’s JSON as `SOLANA_DEVNET_KEYPAIR`. The local wallet file lives in the Git-ignored `.secrets/` directory.
- On first deploy, set `SOLANA_DEVNET_PROGRAM_KEYPAIR` to the program signer’s file path. Its address must match `declare_id!` and `Anchor.toml`. For upgrades, use the existing upgrade authority.
- [GitHub Actions](.github/workflows/devnet.yml) builds the locked SBF artifact and Cloudflare Worker on PRs. On `main` it checks the live program, deploys the Worker, and checks the hosted routes. In the `ravf-devnet-web` Actions environment, set `CLOUDFLARE_API_TOKEN` to an Individual Workers Editor token scoped to `ravf-devnet` and set `CLOUDFLARE_ACCOUNT_ID` as an environment variable.
- To upgrade changed SBF bytecode through Actions, run **RavF devnet** on `main` with **upgrade_program** enabled and configure `SOLANA_DEVNET_KEYPAIR` as an Actions secret. The wallet is never passed to Cloudflare. The job skips upgrades when the deployed bytecode already matches.

```sh
./scripts/deploy-devnet.sh
```

The script uses `https://api.devnet.solana.com` and cleans up temporary signer files on exit.

</details>
