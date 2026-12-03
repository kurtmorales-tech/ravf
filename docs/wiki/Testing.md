# Testing

## Program tests

- LiteSVM tests: `programs/ravf-lending/tests/`. Run against the compiled
  program, never against mocks.
- Unit tests: `cargo test --workspace --locked`.
- Typecheck: `cargo check --workspace --locked`.
- Deploy script syntax: `bash -n scripts/deploy-devnet.sh`.

## Frontend tests

- Typecheck and build: `tsc --noEmit`, then `vite build` in `apps/banking`.
- Frontend unit tests live beside the code (`solana.test.ts`).

## PR evidence

- Every frontend PR needs compressed WebP before/after screenshots
  (max 300 KiB each) in `docs/pr-screenshots/`, per the PR template and
  `docs/frontend-evidence.md`.
- Docs-only PRs: write `Product evidence: not applicable` and say why.
- Verify on live devnet, not a local validator.
