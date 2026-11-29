# RavF lending program

RavF is a Rust and Anchor workspace for a Solana lending market. The program initializes authority-owned market accounts and validates risk limits and market pause settings. The repository deployment workflow targets Solana devnet at `https://api.devnet.solana.com`.

## Check and build

Use the Rust version declared in `Cargo.toml`, Anchor 1.2.2, and the Solana CLI with its SBF build tools.

```sh
cargo check --workspace --locked
cargo test --workspace --locked
bash -n scripts/deploy-devnet.sh
anchor build --program-name ravf_lending --arch v2 --ignore-keys --provider.cluster devnet
```

The build produces `target/deploy/ravf_lending.so` and `target/idl/ravf_lending.json`. A first deployment requires a secure program keypair that matches `declare_id!` and the `[programs.devnet]` entry. If you change the program identity, update both declarations and rebuild.

## Deploy to devnet

The Cloudflare build target is `ravf-devnet`. Link the RavF source repository to this Worker before configuring its build secret.

The local Anchor wallet is `.secrets/devnet-keypair.json` relative to the repository root. The directory is Git-ignored. Use the deployment wallet’s raw JSON as `SOLANA_DEVNET_KEYPAIR` in the deployment environment.

Run the script in a private shell or deployment job provisioned with Anchor 1.2.2 and `solana-keygen`. Configure the Cloudflare job to inject `SOLANA_DEVNET_KEYPAIR` as a build-time secret containing the raw Solana JSON keypair array. A Worker runtime secret applies to that Worker. A deployment shell needs its own secret injection. See [Cloudflare Workers Builds configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#environment-variables).

For a first deployment, set `SOLANA_DEVNET_PROGRAM_KEYPAIR` to the path of the provisioned devnet program signer. The payer wallet must have devnet SOL. For an upgrade, the payer wallet must hold the program's upgrade authority. If the program signer variable is unset, the script uses the declared public program ID for the upgrade.

```sh
./scripts/deploy-devnet.sh
```

The script uses Anchor 1.2.2’s `anchor program deploy` subcommand for the built SBF artifact, with an explicit devnet provider and temporary wallet. It deletes temporary wallet and buffer signer files on exit. The IDL stays in the build output. Keep deploy secrets in the private environment and keep shell tracing disabled when provisioning them. If a deployment is interrupted after a buffer is created, inspect devnet buffers owned by the deployment wallet before retrying.
