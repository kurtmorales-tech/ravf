# Ravfina Corporate Cards — Spec (draft for Kurt's approval)

- Date: 2026-12-02
- Status: DRAFT — spec only, no code written, nothing deployed
- Repo: kurtmorales-tech/ravf, program `ravf_lending` (`Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`, Anchor 1.2.2, devnet only)
- Grounded in live main (head `dfdfc1b1`, read 2026-12-02): `programs/ravf-lending/src/lib.rs` has `fund_loan` / `repay_loan` only — no card code, no spend limits, no freeze, no card accounts. Repo code search for "card" and "Corporate" returns 0 hits on main.
- Companion specs: `insurance-pool-spec-2026-12-02.md`, `investor-pool-spec-2026-12-02.md` (same folder). Card spend can draw on a business credit line funded by the investor pool; card defaults can be covered by the insurance pool.
- Existing design input: `DigitalBankingApplication-MasterPrompt.md` (PR #8 branch `docs/ravfia-banking-brief`, not on main yet) already specifies card management screens — virtual and physical cards, freeze controls, spending limits, card management in the app. This spec is the on-chain half that brief does not cover.
- Kurt's framing (2026-12-02): business banking support and Corporate Cards for businesses under 2 years, even under 1 year; lending backed by insurance; investor funds tracked on a public chain on Solana.
- Follows Kurt's Solana standard: production code only, real Anchor instructions, no placeholders or mocks. Build starts only after Kurt sets the values in "Decisions needed".

## Problem

Ravfina today is a loan program and a wallet site. A business that borrows gets SOL into its wallet and spends it however it likes — there is no card, no per-card limit, no freeze, no record of what was spent where, and no way to give a team member a card without handing them the whole wallet. The roadmap promises Corporate Cards for young businesses (under 2 years, even under 1 year) that banks usually turn away. None of that exists yet.

## Goal

A devnet Corporate Card system where a Ravfina business account holds funds, issues cards to team members with per-card spending limits, freezes/unfreezes cards, and records every card spend on-chain. Devnet only, no real funds, no real card network.

## Non-goals

- No change to `ravf_lending` (no program upgrade, no instruction change). The deployed program stays as-is.
- No real Visa/Mastercard issuance in v1. A spendable card at a real merchant needs a bank/processor partner — that is Phase 3 partner outreach, not this build. V1 is the on-chain card ledger, limits, freeze, and settlement simulation on devnet. The spec says this plainly so nobody mistakes v1 for a live card.
- No credit scoring, no KYC, no physical card manufacturing, no chargebacks.
- No spending at merchants outside the simulation in v1. Real merchant settlement is a partner decision (see "Decisions needed").
- No automatic credit line in v1. Cards spend from funds the business already holds (prepaid model). The credit-line mode (card spend draws a loan) is a later ticket and needs its own decision.

## Design decision (recommended)

Separate Anchor program `ravf_cards`. A card is an on-chain account, not a bank product:

- The business creates a `BusinessAccount` PDA (seeds `["business_account", business]`). It holds the card funds — SOL deposited by the business, or a loan it already received through `ravf_lending` and moved in. Only the business authority can deposit, withdraw unspent funds, and issue cards.
- Each card is a `Card` PDA (seeds `["card", business_account, card_id]`). Fields: holder, limit per period, spent this period, period reset time, frozen flag, active flag. The card holder can spend only up to the remaining limit; the business authority can freeze, change limits, and close the card.
- Spending is recorded by `record_spend`: the card program moves SOL from the business account to a named payee (devnet simulation of a merchant) and writes a `SpendRecord` PDA per transaction (card, amount, payee, memo, timestamp). The on-chain record is the audit trail — it is what a partner or auditor would check later.
- Why this shape: it keeps card money separate from the business's main wallet, enforces limits and freeze on-chain (not just in the UI), and produces a verifiable spend history. The alternative (limits enforced only in the frontend, funds sitting in the business wallet) is not enforceable and would let a cardholder drain the wallet. Rejected.
- Consequence: v1 cards spend SOL on devnet only. Real-world acceptance waits on a partner; the on-chain ledger is built so a partner integration can read it later instead of replacing it.

## How it works

1. Business authority calls `open_business_account` (optionally with an initial deposit). Account starts active.
2. Business authority calls `issue_card` for a team member: cardholder pubkey, spend limit per period, period length (e.g. 30 days). Card starts active, not frozen.
3. Cardholder calls `record_spend` with amount, payee, and memo. The program checks: card active, not frozen, amount > 0, amount <= remaining limit for the current period, amount <= business account balance. It transfers SOL from the business account to the payee and creates a `SpendRecord`. `spent_this_period` increases.
4. When the period ends, anyone calls `rollover_period` (or the next spend auto-rolls) to reset `spent_this_period` to 0 and advance the period start.
5. Business authority calls `freeze_card` / `unfreeze_card` at any time. A frozen card cannot spend; freezing never blocks the business from withdrawing its own funds.
6. Business authority calls `set_card_limit` to raise or lower a card's limit. Lowering takes effect immediately; raising is allowed only by the business authority.
7. Business authority calls `close_card` to deactivate a card. Closing never deletes its `SpendRecord` history.
8. Business authority calls `withdraw_business_funds` to pull unspent SOL out of the business account. Withdrawal cannot take funds already spent.

## Accounts

- `BusinessAccount` PDA, seeds `["business_account", business]`. Fields: business (authority), balance (tracked; actual SOL held by the PDA), total_deposited, total_spent, total_withdrawn, card_count, bump, active.
- `Card` PDA, seeds `["card", business_account, card_id]`. Fields: business_account, card_id, holder, limit_per_period, period_seconds, period_start, spent_this_period, frozen, active, bump.
- `SpendRecord` PDA, seeds `["spend", card, spend_id]`. Fields: card, business_account, holder, payee, amount, memo (short, bounded), spent_at, bump. Created by `record_spend`; never modified or deleted.
- The `Loan` account (from `ravf_lending`) is never written by this program. If a business funds its card account from a loan, that is a normal transfer the business makes itself after `fund_loan`.

## Instructions

| Instruction | Who | What it does |
|---|---|---|
| `open_business_account()` | business authority | Creates the business account PDA. Fails if one already exists for that authority. |
| `deposit_business_funds(amount)` | business authority | Moves SOL into the business account. Fails if account inactive or amount is 0. |
| `issue_card(card_id, holder, limit_per_period, period_seconds)` | business authority | Creates a card PDA for the holder. Fails if card_id already used, limit is 0, or period is 0. |
| `record_spend(card_id, spend_id, amount, payee, memo)` | cardholder | Checks active/not-frozen/limit/balance, transfers SOL to payee, creates SpendRecord. Fails on any check. |
| `rollover_period(card_id)` | anyone | Resets spent_this_period and advances period_start when the period has ended. |
| `freeze_card(card_id)` / `unfreeze_card(card_id)` | business authority | Sets the frozen flag. Frozen cards cannot spend. |
| `set_card_limit(card_id, new_limit)` | business authority | Changes the per-period limit. Takes effect immediately. |
| `close_card(card_id)` | business authority | Deactivates the card. Spend history stays. |
| `withdraw_business_funds(amount)` | business authority | Moves unspent SOL out of the business account. Fails if amount exceeds balance. |

## Math and validation

- All math checked (`checked_add`, `checked_sub`). Remaining limit = `limit_per_period - spent_this_period`; a spend fails if `amount > remaining limit` or `amount > business account balance`.
- Period rollover: if `now >= period_start + period_seconds`, reset `spent_this_period` to 0 and set `period_start` to now before checking the limit. A spend that straddles a period boundary uses the new period.
- `SpendRecord` memo is bounded (e.g. 64 bytes) so account size is fixed.
- Errors: `BusinessAccountInactive`, `UnauthorizedBusinessAuthority`, `CardFrozen`, `CardInactive`, `CardNotFound`, `SpendExceedsLimit`, `InsufficientBusinessBalance`, `InvalidCardLimit`, `InvalidPeriod`, `DuplicateCardId`, `DuplicateSpendId`, `InvalidSpendAmount`.

## Security

- Only the business authority can issue, freeze, limit, close, or withdraw. Only the recorded cardholder can spend on that card.
- Limits and freeze are enforced by the program, not the UI — a direct instruction call cannot bypass them.
- A card can never spend more than its remaining limit or more than the business account holds. The program never moves SOL except: spend (business account → named payee), withdrawal (business account → business authority).
- Spend history is append-only. Closing a card does not erase records.
- No secret, key, or real fund anywhere. Devnet only. No card network credentials exist in v1 and none may be added to the repo.

## Tests (per Kurt's standard — LiteSVM, real program)

- Unit tests for limit math, period rollover math, remaining-limit calculation.
- LiteSVM tests vs the compiled program: full happy path (open → deposit → issue → spend → rollover → spend again → freeze blocks spend → unfreeze allows → close blocks spend), spend over the limit fails, spend over the business balance fails, non-holder spend fails, non-authority freeze fails, limit change takes effect immediately, withdrawal cannot exceed balance, duplicate card_id and duplicate spend_id fail, spend records are readable and complete. No mocks — the real program, real PDAs.
- Build/fmt/clippy gates before handoff.

## Frontend (later ticket, not this build)

- Cards page in `apps/banking` (the banking brief already specifies this screen: card management, freeze controls, spending limits, virtual/physical card views): business balance, card list with remaining limit per card, issue/freeze/limit controls for the authority, spend form and spend history for the holder. Read-only spend history for anyone with the business account address. No signing changes to the direct lending or wallet flows.

## Rollout (devnet only)

1. Build + LiteSVM tests pass.
2. Deploy `ravf_cards` to devnet, new program ID recorded in `Anchor.toml` (devnet section only).
3. Open a test business account, deposit test SOL, issue a test card, record test spends to a test payee, freeze/unfreeze, roll over a period, withdraw — verify every balance and record on-chain.
4. No mainnet step exists. No real funds. No card network step exists in v1.

## Tickets (one per agent session, in order)

1. `ravf_cards` program skeleton + state + errors + unit tests (blocked on Decisions below).
2. Instructions: open/deposit/issue + LiteSVM suite.
3. `record_spend` + `SpendRecord` + rollover + LiteSVM suite.
4. Freeze/limit/close/withdraw + LiteSVM suite.
5. Devnet deploy + on-chain happy-path verification.
6. Frontend Cards page in `apps/banking` (per the banking brief).
7. Credit-line mode design (card spend draws a `ravf_lending` loan) — only after Kurt decides the funding model; separate spec update first.

## Decisions needed from Kurt (build is blocked until these are set)

The build cannot start without the numbers below — they size the card economics, and inventing them would be a placeholder, which Kurt's standard forbids.

1. **Funding model (the blocking decision): prepaid or credit line?** V1 in this spec is prepaid — cards spend funds the business already holds. If Kurt wants cards to draw on a loan/credit line instead (spend now, repay later), that changes the program design (ticket 7 becomes ticket 1). Kurt picks one for v1.
2. **Default card limits** — default per-period limit for a new card (example only: 0.5 SOL per 30 days on devnet) and the default period length. Kurt sets the real numbers.
3. **Card program authority** — who controls the card program's admin functions (same wallet as the market authority today, or a separate cards authority?).
4. **Fees** — is there a fee per card, per spend, or on the business account? If yes, the rate and the fee destination wallet. If no fee in v1, Kurt says so.
5. **Business eligibility** — Kurt already framed the market as businesses under 2 years, even under 1 year. Confirm: is there any minimum (revenue, time in business, prior loan) to open a business account on devnet, or is it open to any business for the pilot?

## Open questions (not blocking the build)

- Virtual only, physical later, or both from the start? Current spec: on-chain cards have no physical form in v1; physical is a partner/manufacturing decision.
- Should a cardholder be able to request a limit increase on-chain (business approves), or only the business sets limits? Current spec: business sets limits only.
- Should card defaults (spending beyond a credit line, if that mode is chosen) be covered by the insurance pool? Current spec: prepaid v1 has no default; the question matters only for credit-line mode.
- Real card network partner: which processor/bank route does Kurt want to pursue in Phase 3 outreach (bank partner, card-as-a-service provider, or direct network)? That choice shapes ticket 7 and the partner drafts, not this build.
