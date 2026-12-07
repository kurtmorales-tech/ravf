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

## Hosted browser checks after a Devnet release

The [deploy workflow](../../.github/workflows/devnet.yml) checks served HTML
for the overview, loan lookup, wallet and developer routes. It does not
exercise browser JavaScript, wallet permissions or transactions.

1. Open the [Devnet Worker](https://ravf-devnet.anthonycabalo2.workers.dev)
   in a clean browser. Follow **Loan lookup** from the sidebar, enter
   `not-a-loan`, and select **Look up loan**. Expect “Enter a valid Solana
   address for the loan.” Then look up a known Devnet loan and check its
   address, outstanding balance and status against the finalized account.
   No wallet is needed for lookup.
2. Open **Earn** directly and refresh. Wait for **Earn on your USDC** and
   **Your earn account** to appear; this route renders in the browser. With
   no compatible wallet installed, expect the explanation and a disabled
   **Connect wallet** button. This verifies the disconnected page, not the
   positions API or deposit and withdrawal.
3. If a dedicated wallet is available, verify it is on Devnet before
   connecting. With the relevant Devnet account selected, verify the loaded
   state and the review screen without approving a transaction. Only with
   explicit signing authorization, record the loan address, finalized
   transaction links, and outstanding balance after funding, partial
   repayment and final repayment to zero. Earn uses Devnet USDC; its
   operation receipts are separate from native SOL loan receipts.
4. Record the commit, Worker version, route, browser state and which steps
   were skipped. A rendered page or an unsigned review does not prove
   that a loan was funded, repaid, or that Earn moved funds.

## PR evidence

- Every frontend PR needs compressed WebP before/after screenshots
  (max 300 KiB each) in `docs/pr-screenshots/`, per the PR template and
  `docs/frontend-evidence.md`.
- Docs-only PRs: write `Product evidence: not applicable` and say why.
- Verify on live devnet, not a local validator.
