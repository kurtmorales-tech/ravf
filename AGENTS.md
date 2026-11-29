# RavF project brief

RavF is a Rust and Anchor workspace. The program lives in `programs/ravf-lending` and manages authority-owned markets, risk limits, and pause settings. Keep development focused on the Rust program and its deployment workflow.

Use `cargo check --workspace --locked`, `cargo test --workspace --locked`, and `bash -n scripts/deploy-devnet.sh` for offline verification. Anchor's configured provider is devnet. Its local wallet path is `.secrets/devnet-keypair.json`, resolved from the repository root. The repository deploy entry point is `scripts/deploy-devnet.sh`, which deploys the built SBF artifact with `anchor program deploy --provider.cluster devnet`. The deployment runner injects `SOLANA_DEVNET_KEYPAIR` from its secret store. Keep wallet data out of source files and logs.
