# Architecture

## Repo layout

- `programs/ravf-lending` — Anchor program. Authority-owned markets,
  fixed-term native SOL loans. No collateral, no credit scoring.
- `apps/banking` — Banking frontend (Overview, Wallet, Lending, Developers).
- `.github/workflows/devnet.yml` — Devnet deploy workflow.
- `.github/workflows/frontend-evidence.yml` — PR screenshot checks.
- `scripts/deploy-devnet.sh` — Program deploy entry point (devnet only).
- `docs/` — Docs and wiki source pages.

## Program

- Program ID (devnet): `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`
- Instructions: `fund_loan`, `repay_loan`.
- The `Loan` account is the source of truth: market, lender, borrower,
  outstanding balance. Account layout (offsets verified 2026-12-03):
  market 8–40, lender 40–72, borrower 72–104.
- Market authority is the lender. Only the borrower repays, only up to the
  remaining balance.

## Rules

- Devnet only. Never mainnet, never real funds, never secrets or keys in
  the repo.
- Production code only: real Anchor instructions, no placeholders or mocks.
- If a value Kurt has not set blocks a build, stop and report the one value
  needed.
