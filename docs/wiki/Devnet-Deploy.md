# Devnet Deploy

Devnet only. Never mainnet, never real funds.

## Frontend

- [RavF devnet](https://github.com/kurtmorales-tech/ravf/blob/main/.github/workflows/devnet.yml) builds and dry-runs the
  banking app on GitHub-hosted runners for pull requests. On `main` it deploys
  that prebuilt output to the [devnet Worker](https://ravf-devnet.anthonycabalo2.workers.dev)
  and checks the hosted routes. Re-run the workflow on `main` to retry a deploy.
- Set the account-scoped Workers API token as `CLOUDFLARE_API_TOKEN` and the
  account ID as `CLOUDFLARE_ACCOUNT_ID` in the main-only `ravf-devnet-web`
  Actions environment. Pull requests do not use these credentials.
- Record the previous Worker version so it can be restored if the new
  deployment fails its smoke checks.

## Program

- Deploy entry point: `scripts/deploy-devnet.sh`, which runs
  `anchor program deploy --provider.cluster devnet` with the pinned SBF
  artifact. Program upgrades happen only on explicit request, never
  automatically. Dispatch the workflow on `main` with `upgrade_program`
  enabled and configure `SOLANA_DEVNET_KEYPAIR` in GitHub Actions before
  requesting a signed upgrade. The normal comparison against finalized devnet
  uses no private key.

## Pilot

- Pilot test wallets are funded by Kurt's airdrop. Public devnet faucets
  are closed; do not retry them.
- Verify on live devnet after every deploy: open the hosted app, check the
  lending page, and confirm the program ID matches
  `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`.
