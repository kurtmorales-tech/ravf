# Ravfia

<img src="Ravfia.jpeg" alt="Ravfia logo with a gold R shield and wordmark" width="240">

A Rust and Anchor lending program for **Solana devnet**. Fund a fixed-term SOL loan, repay it in pieces, and watch the balance hit zero. 🎯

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
anchor build --program-name ravf_lending --arch v2 --ignore-keys --provider.cluster devnet
```

Find the program in `target/deploy/ravf_lending.so` and the IDL in `target/idl/ravf_lending.json`.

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
