# Devnet Deploy

Devnet only. Never mainnet, never real funds.

## Frontend

- `.github/workflows/devnet.yml` deploys the banking app to the Cloudflare
  Worker from `main` automatically.
- Keep the current devnet version available for rollback: redeploy the
  previous Worker version before promoting a new one.

## Program

- Deploy entry point: `scripts/deploy-devnet.sh`, which runs
  `anchor program deploy --provider.cluster devnet` with the pinned SBF
  artifact. Program upgrades happen only on explicit request, never
  automatically.
- Worker deploys need a Worker-scoped `CLOUDFLARE_API_TOKEN` in the
  `ravf-devnet-web` Actions environment.

## Pilot

- Pilot test wallets are funded by Kurt's airdrop. Public devnet faucets
  are closed; do not retry them.
- Verify on live devnet after every deploy: open the hosted app, check the
  lending page, and confirm the program ID matches
  `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`.
