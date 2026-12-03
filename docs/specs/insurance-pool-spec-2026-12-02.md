# Ravfina Insurance Pool — Spec (draft for Kurt's approval)

- Date: 2026-12-02
- Status: DRAFT — spec only, no code written, nothing deployed
- Repo: kurtmorales-tech/ravf, program `ravf_lending` (`Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`, Anchor 1.2.2, devnet only)
- Follows Kurt's Solana standard: production code only, real Anchor instructions, no placeholders or mocks. Build starts only after Kurt sets the values in "Decisions needed".

## Problem

Loans in `ravf_lending` are unsecured. `fund_loan` sends SOL straight from the lender (market authority) to the borrower, and `repay_loan` only moves what the borrower chooses to pay. If a borrower never repays, the lender loses the full remaining balance. There is no coverage, no backstop, no recovery path. That blocks real lenders from funding through Ravfina.

## Goal

A devnet insurance pool that pays the lender part of the unpaid balance when a covered loan defaults. The pool is funded by premiums paid per loan plus an initial seed. It never touches real funds, never runs on mainnet.

## Non-goals

- No change to `ravf_lending` (no program upgrade, no instruction change). The deployed program stays as-is.
- No collateral, no liquidation, no credit scoring, no KYC.
- No automatic payout. A claim is filed by the lender and paid from the pool only when the loan is past due.
- No investor returns from this pool. Investor pool is a separate spec.

## Design decision (recommended)

Separate Anchor program `ravf_insurance`, not an extension of `ravf_lending`.

- Why: the lending program is deployed on devnet and working. Extending it would need a program upgrade and a re-audit of `fund_loan`/`repay_loan`. A separate program reads the `Loan` account (owner-checked against the lending program ID) and never writes to it.
- Alternative (not recommended): add a CPI from `fund_loan` into insurance. Rejected for now — it couples the two programs and forces a lending upgrade.

## How it works

1. Kurt (pool authority) creates the pool with `initialize_pool`: premium rate, coverage cap, grace period, pool paused = true until seeded.
2. Pool is seeded with SOL (see "Decisions needed" — who funds the seed).
3. Lender funds a loan through the existing `fund_loan`, then calls `buy_coverage` for that loan. Premium = principal × premium_bps / 10,000, paid from the lender into the pool vault. A `Coverage` account is created for the loan. Coverage must be bought before the loan's due date.
4. Borrower repays normally through `repay_loan`. Nothing changes for the borrower.
5. If the loan is past `due_at` + grace period and still has a remaining balance, the lender calls `file_claim`. The pool pays min(remaining balance, coverage cap, pool balance) to the lender and closes the coverage. One claim per loan, ever.
6. If the loan is fully repaid, the lender (or anyone) calls `close_coverage` to close the dead coverage account and reclaim its rent.

## Accounts

- `InsurancePool` PDA, seeds `["insurance_pool", authority]`. Fields: authority, premium_bps, coverage_cap_bps, grace_period_seconds, total_premiums, total_paid_out, bump, paused.
- `Coverage` PDA, seeds `["coverage", pool, loan_pubkey]`. Fields: pool, loan, lender, premium_paid, claimed (bool), bump.
- Pool vault: a system account PDA, seeds `["insurance_vault", pool]`, holds the SOL. Only the program can move from it, only via `file_claim`.
- The `Loan` account is passed read-only. The program checks its owner is the `ravf_lending` program ID and reads `loan.lender`, `loan.remaining`, `loan.terms.due_at`. The lending program is never written to.

## Instructions

| Instruction | Who | What it does |
|---|---|---|
| `initialize_pool(premium_bps, coverage_cap_bps, grace_period_seconds)` | pool authority | Creates pool + vault, paused = true |
| `configure_pool(...)` | pool authority | Changes rates/grace/pause. Never changes past coverage. |
| `seed_pool(amount)` | anyone (expected: Kurt/treasury) | Moves SOL into the vault |
| `buy_coverage()` | lender of the loan | Pays premium, creates Coverage. Fails if loan due date passed, pool paused, premium is 0, or coverage already exists. |
| `file_claim()` | lender of the loan | Requires now > due_at + grace, remaining > 0, not claimed. Pays min(remaining, principal × coverage_cap_bps / 10,000, vault balance). Marks claimed. |
| `close_coverage()` | anyone | Closes Coverage when loan remaining is 0 or coverage already claimed. Rent back to lender. |

## Math and validation

- All math checked (`checked_mul`, `checked_div`, `checked_sub`). Premium and payout round down; the pool never pays more than it holds.
- `premium_bps` and `coverage_cap_bps` must satisfy 0 < premium_bps < 10,000 and 0 < coverage_cap_bps <= 10,000.
- Payout uses the loan's live `remaining` at claim time, so partial repayments reduce the payout.
- Errors: `PoolPaused`, `UnauthorizedPoolAuthority`, `InvalidPoolConfig`, `CoverageAlreadyExists`, `CoverageNotFound`, `AlreadyClaimed`, `LoanNotPastDue`, `LoanFullyRepaid`, `InsufficientPoolBalance`, `InvalidLoanAccount`.

## Security

- Only the recorded lender can file a claim for a loan. Only the pool authority can change rates or pause.
- Vault is a PDA owned by the insurance program; no instruction moves SOL out except `file_claim`, and only to the recorded lender.
- Claim requires the loan to be past due + grace, so a lender cannot claim a healthy loan.
- Pool pause stops new coverage and claims; it never freezes repayments (those live in `ravf_lending`).
- No secret, key, or real fund anywhere. Devnet only.

## Tests (per Kurt's standard — LiteSVM, real program)

- Unit tests for premium/payout math, validation bounds, rounding down.
- LiteSVM tests vs the compiled program: full happy path (seed → buy → default → claim pays exact amount), partial repayment reduces payout, claim before due date fails, double claim fails, non-lender claim fails, paused pool blocks buy/claim, empty pool caps payout at vault balance, fully repaid loan closes coverage.
- Build/fmt/clippy gates before handoff. No mocks of the lending program — tests create a real `Loan` account shape through the real lending program or a fixture with the correct owner and layout.

## Frontend (later ticket, not this build)

- Read-only panel on the Lending page: pool balance, premium rate, coverage status per loan, claim button for the lender when eligible. No signing changes to the lending flow.

## Rollout (devnet only)

1. Build + LiteSVM tests pass.
2. Deploy `ravf_insurance` to devnet, new program ID recorded in `Anchor.toml` (devnet section only).
3. Seed pool with test SOL, run the happy path on devnet, verify payout lands in the lender wallet.
4. No mainnet step exists. No real funds.

## Tickets (one per agent session, in order)

1. `ravf_insurance` program skeleton + state + errors + unit tests (blocked on Decisions below).
2. Instructions: initialize/configure/seed/buy/claim/close + LiteSVM suite.
3. Devnet deploy script + on-chain happy-path verification.
4. Frontend read-only coverage panel.

## Decisions needed from Kurt (build is blocked until these are set)

The build cannot start without the numbers below — they size the pool and the payout math, and inventing them would be a placeholder, which Kurt's standard forbids.

1. **Premium rate and coverage cap (the blocking decision): premium_bps and coverage_cap_bps.** Example only, not a proposal: premium 200 bps (2% of principal) and coverage cap 5,000 bps (50% of principal). Kurt sets the real numbers.
2. **Grace period after due date before a claim can be filed** (example: 7 days).
3. **Who seeds the pool and with how much test SOL** (expected: Kurt / Ravfia treasury wallet on devnet).
4. **Pool authority wallet** — same as the market authority, or a separate insurance authority?

## Open questions (not blocking the build)

- Should premiums be refunded in part if a loan is repaid early? Current spec: no — premium is earned at purchase. Kurt can change this before ticket 1.
- Should coverage be mandatory for every loan, or opt-in per loan? Current spec: opt-in per loan.
