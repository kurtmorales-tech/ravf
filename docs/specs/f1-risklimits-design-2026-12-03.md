# Ravfina F1 — RiskLimits Design (draft for Kurt's decision)

- Date: 2026-12-03
- Status: DRAFT — design spec only, no code written, nothing deployed
- Repo: kurtmorales-tech/ravf, program `ravf_lending` (`Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`, Anchor 1.2.2, devnet only)
- Closes audit finding F1 from issue #13 (2026-12-02 audit, main `dfdfc1b1`). F2 is fixed by PR #18 (open), F3 by PR #20 (open).
- Follows Kurt's Solana standard: production code only, real Anchor instructions, no placeholders or mocks. Build starts only after Kurt picks an option in "Decisions needed".

## Problem

`RiskLimits` (`max_loan_to_value_bps`, `liquidation_threshold_bps`) are validated for
internal consistency in `initialize_market` / `configure_market`
(`0 < max_loan_to_value_bps < liquidation_threshold_bps < 10,000`) but are NEVER enforced:
`fund_loan` accepts caller-supplied `principal` / `total_due` with no check against the
market limits, and `total_due` only needs `>= principal` — no rate or fee derivation.
A market authority can fund any terms regardless of the limits it configured.

Worse, the limits cannot be enforced as written, because the program has no collateral
at all: there is no collateral account, no collateral amount in `LoanTerms`
(`principal`, `total_due`, `due_at` only), no price feed, and no liquidation
instruction. `max_loan_to_value_bps` has no value to be a ratio of, and
`liquidation_threshold_bps` has nothing to liquidate. The two fields are
un-enforceable in the current program shape, not just un-checked.

## Goal

Decide, on-chain and in writing, what the market limits mean and how they bind
`fund_loan` — or remove them. The decision must be made before v0.1.0, because
every later spec depends on it: the insurance pool spec pays claims off the loan's
`remaining` (which starts at `total_due`), and the investor pool spec funds loans
through a CPI into `fund_loan` (so any cap also constrains pool-funded loans).

## Non-goals

- No collateral, no liquidation, no credit scoring, no KYC in the v0.1.0 path.
- No change to `repay_loan` (repayment math is already checked and stays as-is).
- No change to the deployed devnet program until Kurt picks an option. This spec
  is the decision document; the program change is a later ticket.

## Options

| # | Option | Program change | What it guarantees |
|---|---|---|---|
| A | **Enforce a rate cap in `fund_loan` (recommended for v0.1.0)** | Add one field to `RiskLimits` (e.g. `max_total_due_bps`: total_due may not exceed principal x bps / 10,000), checked in `fund_loan` against `market.limits`. No new accounts, no new instructions. | No loan can be funded with terms above the market's own cap. Uses only data the program already has. |
| B | **Enforce LTV properly** | Add collateral: a collateral amount per loan, a valuation source (oracle or fixed), and a liquidation instruction. New accounts, new instructions, new program surface. | Real LTV enforcement and liquidation. This is a new feature, not a fix — it needs a collateral model and a price-source decision first. |
| C | **Remove `RiskLimits`** | Delete both fields from `Market`, delete `RiskLimits::validate`. | Honest cleanup: stops advertising limits the program cannot enforce. Market layout changes. |
| D | **Keep limits as config-only policy** | None. Document in the README and the site that the limits are declared policy only, enforced off-chain by the lending page's form validation, and are NOT a security guarantee. | Zero program change. Weakest: any direct instruction call bypasses the limits. |

## Design decision (recommended): Option A

Enforce a rate cap in `fund_loan` for v0.1.0, and defer Option B until a collateral
model exists. Reasons:

- It is enforceable today with the data on hand: `principal` and `total_due` are
  already instruction arguments, so the check is one comparison in `fund_loan`.
- It closes the actual hole the audit found (unbounded caller-supplied `total_due`).
- It needs no oracle, no new account, and no new instruction: `configure_market`
  already takes a fresh `RiskLimits`, so the cap value is settable the same way the
  existing limits are.
- Option B is real but is a separate build (collateral + valuation + liquidation),
  and Option C throws away the only lever a market authority has to bound its own
  terms. Option D leaves the audit finding open.

If Kurt picks A, the two existing `RiskLimits` fields stay as validated config for
now (they become meaningful once Option B lands) and are NOT deleted; the spec for
Option B later decides whether they stay or go. If Kurt picks C instead, the
tickets below change to a removal (delete fields, update tests, redeploy).

## How it works (Option A)

1. `RiskLimits` gains `max_total_due_bps: u16` (name to confirm in ticket 1).
   `RiskLimits::validate` adds `0 < max_total_due_bps` (upper bound is Kurt's call —
   see Decisions).
2. `fund_loan` computes `max_total_due = principal x max_total_due_bps / 10,000`
   with checked math and requires `total_due <= max_total_due`, else a new
   `MarketError::TotalDueExceedsCap` error. The existing `total_due >= principal`
   check stays.
3. `configure_market` can lower or raise the cap for future loans. It never changes
   loans already funded (their `terms` are stored on the `Loan` account).
4. The lending page's fund form (PR #18, open) adds a client-side check mirroring
   the cap, so the lender sees the rejection before signing. The on-chain check is
   the guarantee; the form check is convenience only.

## Accounts and instructions (Option A)

- `Market` layout gains one `u16` field. `Market::INIT_SPACE` grows accordingly.
  Existing devnet market accounts must be re-initialized after the upgrade
  (devnet only; no mainnet markets exist).
- No new accounts. No new instructions. `initialize_market` / `configure_market`
  take the extended `RiskLimits` as before.
- New error: `TotalDueExceedsCap` ("Total due exceeds the market's maximum for this principal.").

## Math and validation

- All math checked (`checked_mul`, `checked_div`). The cap computation rounds down;
  a loan at exactly the cap funds, one lamport above it fails.
- `max_total_due_bps` must satisfy `0 < max_total_due_bps` and Kurt's chosen upper
  bound (see Decisions). It is independent of the two existing fields, whose
  `0 < max < threshold < 10,000` validation is unchanged.
- Errors: existing `InvalidRiskLimits` (extended), new `TotalDueExceedsCap`.

## Security

- The cap binds the market authority itself: the lender in `fund_loan` must be the
  market authority (existing constraint), so the cap is a self-imposed bound that
  can only be raised through `configure_market` — which is also authority-only and
  leaves an on-chain record. A market authority can still raise its own cap, so
  the cap protects borrowers and downstream pools from mistakes and from a
  misconfigured market, not from a malicious authority. That limit is stated here
  on purpose; it is not a hidden assumption.
- No change to who can fund, repay, or pause a market. No new authority.
- No secret, key, or real fund anywhere. Devnet only.

## Tests (per Kurt's standard — LiteSVM, real program)

- Unit tests for the cap math, boundary (exactly at cap funds, one lamport over
  fails), and the extended `RiskLimits::validate` bounds.
- LiteSVM tests vs the compiled program, extending the F3 suite (PR #20, open):
  fund at the cap succeeds, fund above the cap fails without moving SOL,
  `configure_market` raising the cap lets the same terms fund, lowering it blocks
  them, existing loans unaffected by a cap change. Build/fmt/clippy gates before
  handoff.

## Frontend (later ticket, not this build)

- Fund form on `/lending` reads the market's cap and validates `total_due` before
  building the transaction, showing the cap to the lender. No signing change.

## Rollout (devnet only)

1. Build + unit + LiteSVM tests pass.
2. Upgrade the devnet program via the pinned-SBF workflow (`.github/workflows/devnet.yml`,
   manual dispatch, bytecode compare). Record the new build in the repo.
3. Re-initialize the devnet market(s) with the extended limits; verify a fund at
   the cap succeeds and one above it fails on devnet.
4. No mainnet step exists. No real funds.

## Tickets (one per agent session, in order)

1. Program change: `max_total_due_bps` in `RiskLimits`, cap check in `fund_loan`,
   new error, unit tests (blocked on Decisions below).
2. LiteSVM cap tests, extending the F3 suite.
3. Devnet program upgrade + market re-init + on-chain cap verification.
4. Frontend fund-form cap check.

(If Kurt picks B, C, or D instead, tickets 1–4 are replaced by that option's own
ticket list, drafted the same way before any code.)

## Decisions needed from Kurt (build is blocked until these are set)

1. **Which option: A, B, C, or D?** Recommended: A for v0.1.0, B deferred until a
   collateral model exists.
2. **If A: the cap model.** Flat markup cap (`total_due <= principal x bps / 10,000`,
   one number per market) or APR-based cap (rate x term, needs a rate field and a
   term derivation)? Example only, not a proposal: flat cap 11,000 bps (total due
   at most 110% of principal). Kurt sets the real model and number.
3. **If A: the upper bound for the cap value itself** — is there a maximum
   `max_total_due_bps` the program should refuse (e.g. 20,000 bps), or is any
   positive value allowed?
4. **If B (deferred): the collateral model and price source** — what collateral,
   how it is valued, who liquidates. Not needed for the v0.1.0 path.

## Open questions (not blocking the build)

- Should the cap also bound `due_at` (a maximum loan term)? Current spec: no —
  term is lender-entered and unchecked beyond "future date". Kurt can add a term
  cap before ticket 1.
- Should the insurance pool premium be computed off the capped `total_due` or off
  `principal`? Current insurance spec uses principal; unchanged by this spec.

## Cross-references

- Issue #13 (audit): F1 is this finding. F2 fixed by PR #18, F3 by PR #20.
- `docs/specs/insurance-pool-spec-2026-12-02.md` (PR #21, open): claim payout uses
  the loan's live `remaining`, which starts at `total_due` — a cap on `total_due`
  also caps the maximum claim.
- `docs/specs/investor-pool-spec-2026-12-02.md` (PR #21, open): the investor pool
  funds loans through a CPI into `fund_loan`, so the cap constrains pool-funded
  loans too; the pool cannot fund terms above the market cap.
- `programs/ravf-lending/src/lib.rs` on main `dfdfc1b1`: `RiskLimits::validate`,
  `LoanTerms::validate`, `fund_loan` — the exact code this spec is grounded in.
