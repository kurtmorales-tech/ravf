# Devnet Deploy

Devnet only. Never mainnet, never real funds.

## Frontend

- [RavF devnet](https://github.com/kurtmorales-tech/ravf/blob/main/.github/workflows/devnet.yml) builds and dry-runs the legacy banking app. The `ravf-devnet` Worker is retained but its public and preview routes are disabled. Do not rerun an older workflow to publish it.
- Release-specific credentials and hosted checks belong to the replacement pipeline. The previous `ravf-devnet-web` environment used `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; the legacy build-only job does not consume either.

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
- Verify the devnet program ID against `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`. Run hosted app checks only against an authorized replacement candidate.
