# Testing

## Program tests

- LiteSVM tests: `programs/ravf-lending/tests/`. Run against the compiled
  program, never against mocks.
- Unit tests: `cargo test --workspace --locked`.
- Typecheck: `cargo check --workspace --locked`.
- Deploy script syntax: `bash -n scripts/deploy-devnet.sh`.

## Read-only Devnet loan check

From the repository root, pass the loan account address (PDA), not a wallet
address or transaction signature:

```sh
python3 scripts/check-devnet-loan.py <LOAN_PDA> --expect-remaining 0
```

This reads finalized Devnet account state and exits nonzero if the account
is not a RavF loan or the balance does not match. It needs no wallet, signs
nothing, and does not verify individual repayment receipts or any hosted UI.
Run the offline checks with `python3 scripts/test-check-devnet-loan.py`.

## Frontend tests

- Typecheck and build: `tsc --noEmit`, then `vite build` in `apps/banking`.
- Frontend unit tests live beside the code (`solana.test.ts`).

## PR evidence

- Every frontend PR needs compressed WebP before/after screenshots
  (max 300 KiB each) in `docs/pr-screenshots/`, per the PR template and
  `docs/frontend-evidence.md`.
- Docs-only PRs: write `Product evidence: not applicable` and say why.
- Verify on live devnet, not a local validator.
