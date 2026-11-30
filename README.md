# Ravfia

<img src="apps/banking/public/ravfia-mark.png" alt="Ravfia telescope logo" width="96">

A wallet and loan workspace for **Solana Devnet**, with a read-only view of **RVCN and RFCN on mainnet**. Explore your account, follow a loan, and understand the controls behind each token. 🎯

<details>
<summary>🌐 Run the portal</summary>

Use Node.js 22.12 or later from the repository root.

```sh
cd apps/banking
npm ci
npm run typecheck
npm test
npm run build
npm run dev
```

The development server prints its local URL. Cloud users need a configured HTTP preview to open it from their browser. The app includes a landing page, Devnet wallet, loan lookup, mainnet token references, and guides at `/developers`.

Serve a completed build with the application server.

```sh
HOST=0.0.0.0 PORT=3000 npm start
```

The `/health` endpoint reports process liveness. Live readings require Solana RPC connectivity. On a managed Cloud machine with Node.js 24, set `NODE_USE_ENV_PROXY=1` when starting the server to use the configured network proxy.

The wallet discovers compatible browser wallets through Wallet Standard. Transfer review requires a successful Devnet simulation, and signing stays with the selected wallet. Mainnet token pages read the configured mint addresses independently.

</details>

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
cargo build-sbf --manifest-path programs/ravf-lending/Cargo.toml --arch v2 --tools-version v1.57 -- --locked
mkdir -p target/idl target/types
anchor idl build -p ravf_lending --provider.cluster devnet -o target/idl/ravf_lending.json -t target/types/ravf_lending.ts -- --locked
```

Find the program in `target/deploy/ravf_lending.so` and the IDL in `target/idl/ravf_lending.json`. Building directly with the SBF tools preserves the configured program address; deployment requires the matching program signer for a first deployment or the current upgrade authority for an upgrade.

</details>

<details>
<summary>🔎 Wallet history</summary>

The wallet can page through Devnet transactions, including associated token accounts, when its RPC provider supports `getTransactionsForAddress`. Set a public, browser-safe `VITE_SOLANA_RPC_URL` at build time to use another Devnet provider. Without support, the wallet shows recent address activity instead. Never put a secret key in this URL.

</details>

<details>
<summary>🚀 Deploy to devnet</summary>

- Inject the funded devnet wallet’s JSON as `SOLANA_DEVNET_KEYPAIR`. The local wallet file lives in the Git-ignored `.secrets/` directory.
- On first deploy, set `SOLANA_DEVNET_PROGRAM_KEYPAIR` to the program signer’s file path. Its address must match `declare_id!` and `Anchor.toml`. For upgrades, use the existing upgrade authority.
- For Cloudflare, link `ravf-devnet` to the source repo and add the wallet JSON as a [build-time secret](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#environment-variables).

```sh
./scripts/deploy-devnet.sh
```

The script uses `https://api.devnet.solana.com` and cleans up temporary signer files on exit.

</details>
