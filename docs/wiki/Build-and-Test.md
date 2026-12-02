# Build and test

Run these commands at the repository root. They build and check the code without
deploying a Worker or signing an on-chain transaction.

## Website

```sh
npm --prefix apps/banking ci
npm --prefix apps/banking run typecheck
npm --prefix apps/banking test
npm --prefix apps/banking run build
```

An optional `VITE_SOLANA_RPC_URL` selects a browser-safe Devnet RPC. Vite
includes this URL in the browser bundle, so do not put credentials in it.
See [the sample configuration](https://github.com/kurtmorales-tech/ravf/blob/main/apps/banking/.env.example).

## On-chain program

The repository pins Anchor 1.2.2. With Rust and the Solana SBF tools installed:

```sh
cargo check --workspace --locked
cargo test --workspace --locked
bash -n scripts/deploy-devnet.sh
cargo build-sbf --manifest-path programs/ravf-lending/Cargo.toml --arch v2 --tools-version v1.57
```

The SBF artifact is `target/deploy/ravf_lending.so`. Build success does not
prove that this artifact matches a deployed program. Treat deployments and
upgrades as separate operator tasks, and verify the cluster, address, and
authority explicitly before any authorized release.

See [Contributing and security](Contributing-and-Security.md) for PR review.
