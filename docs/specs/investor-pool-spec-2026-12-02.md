# Ravfina Investor Pool — Spec (draft for Kurt's approval)

- Date: 2026-12-02
- Status: DRAFT — spec only, no code written, nothing deployed
- Repo: kurtmorales-tech/ravf, program `ravf_lending` (`Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`, Anchor 1.2.2, devnet only)
- Grounded in live main (head `dfdfc1b1`, read 2026-12-02): `programs/ravf-lending/src/lib.rs` has no investor code — `fund_loan` sends SOL straight from the market authority's own wallet to the borrower, so today one wallet funds every loan. No pooled capital, no shares, no yield split exists.
- Companion spec: `insurance-pool-spec-2026-12-02.md` (same folder). The insurance pool pays claims to the recorded lender; if the lender is the investor pool, claim payouts flow back into pool assets.
- Follows Kurt's Solana standard: production code only, real Anchor instructions, no placeholders or mocks. Build starts only after Kurt sets the values in "Decisions needed".

## Problem

Today the market authority (one wallet) is the only lender. Every loan is funded from that wallet, and every repayment returns to it. There is no way for anyone else to put capital into Ravfina lending, and no on-chain record of who funded what or what they earned. The roadmap says investor funds are tracked on a public chain on Solana — that does not exist yet.

## Goal

A devnet investor pool where multiple investors deposit SOL, the pool funds loans, repayments flow back into the pool, and each investor's share of the pool (and their yield) is tracked on-chain. Devnet only, no real funds.

## Non-goals

- No change to `ravf_lending` (no program upgrade, no instruction change). The deployed program stays as-is.
- No tokenized shares in v1. Shares are an internal ledger in the pool program (see "Open questions"). No SPL mint, no trading.
- No credit scoring, no KYC, no collateral, no liquidation.
- No automatic loan selection. The pool authority picks which loans the pool funds, one at a time.
- No guaranteed return. Investors earn only what borrowers actually repay, minus the fee Kurt sets.

## Design decision (recommended)

Separate Anchor program `ravf_investor`. The pool itself becomes the lender:

- The pool program owns a system-owned PDA wallet (seeds `["investor_wallet", pool]`). That wallet is the market authority of a new `ravf_lending` market, so it can fund loans through the existing `fund_loan` (the PDA signs the CPI via seeds) and receive repayments through the existing `repay_loan` (borrower pays the pool wallet, which is the recorded lender on every pool-funded loan).
- Why this shape: it uses the lending program exactly as deployed — no upgrade, no new instruction there. Funding and repayment stay on-chain and automatic. The alternative (pool pays the authority's wallet, authority funds loans by hand, authority returns repayments by hand) is trust-based and leaves the pool's books disconnected from the real money flow. Rejected.
- Consequence: the investor pool needs its own market (a new `Market` account with authority = pool wallet PDA). The existing devnet market, if any, is untouched and keeps working for direct lending.

## How it works

1. Kurt (pool authority) creates the pool with `initialize_pool`: fee rate, minimum deposit, withdrawal rules, pool paused = true until opened.
2. Investors call `deposit` and send SOL into the pool wallet. They receive shares: shares = amount × total_shares / total_assets, where total_assets = pool wallet balance + outstanding loan principal. First deposit sets the rate (1 share per lamport).
3. Pool authority calls `fund_loan_from_pool` for a chosen loan (loan_id, terms). The pool program CPIs into `ravf_lending` `fund_loan` with lender = pool wallet PDA, moving principal from the pool wallet to the borrower. Pool state records outstanding principal += principal and the loan as pool-funded.
4. Borrower repays normally through `repay_loan`, paying the pool wallet (the recorded lender). Anyone then calls `sync_loan` so the pool reads the `Loan` account (owner-checked against the lending program ID) and updates outstanding principal and total repaid. Repaid interest is pool profit; it raises the value of every share.
5. An investor calls `withdraw` to redeem shares. They receive shares × total_assets / total_shares, paid from the pool wallet — but only from the unallocated balance (wallet balance minus outstanding principal is never touched by funding; withdrawals cannot pull out money that is currently lent out). If the pool is short on free balance, the withdrawal fails until loans repay.
6. If a loan defaults (past `due_at`, still has a remaining balance), the loss stays in the pool: outstanding principal is written down via `sync_loan` once the loan is recognised as defaulted, which lowers every share's value equally. If the loan had insurance coverage (separate spec), the claim payout lands in the pool wallet as the lender and is picked up by the same sync.

## Accounts

- `InvestorPool` PDA, seeds `["investor_pool", authority]`. Fields: authority, wallet (pool wallet PDA), fee_bps, min_deposit, total_shares, outstanding_principal, total_funded, total_repaid, total_fees, bump, paused.
- Pool wallet: system-owned PDA, seeds `["investor_wallet", pool]`. Holds the SOL. Only the pool program can move from it, only via `fund_loan_from_pool` and `withdraw` (and fee payout, see below). It is also the market authority and the recorded lender on pool-funded loans.
- `InvestorPosition` PDA, seeds `["investor_position", pool, investor]`. Fields: pool, investor, shares, total_deposited, total_withdrawn, bump.
- `PoolLoan` PDA, seeds `["pool_loan", pool, loan_pubkey]`. Fields: pool, loan, principal, funded_at, repaid (synced), defaulted (bool), bump. Created by `fund_loan_from_pool`, updated by `sync_loan`.
- The `Loan` account is passed read-only. The program checks its owner is the `ravf_lending` program ID and reads `loan.lender` (must equal the pool wallet), `loan.remaining`, `loan.terms`. The lending program is never written to.

## Instructions

| Instruction | Who | What it does |
|---|---|---|
| `initialize_pool(fee_bps, min_deposit, ...)` | pool authority | Creates pool + wallet PDA, paused = true |
| `configure_pool(...)` | pool authority | Changes fee/min-deposit/pause. Never changes past shares or loans. |
| `open_pool()` | pool authority | Unpauses deposits and funding (after the market is set up with the pool wallet as authority) |
| `deposit(amount)` | investor | Moves SOL into the pool wallet, mints shares at the current rate. Fails if paused, below min deposit, or amount is 0. |
| `fund_loan_from_pool(loan_id, terms)` | pool authority | CPIs `fund_loan` with lender = pool wallet PDA. Fails if paused, principal > free balance, or terms invalid (lending program's own validation still applies). Creates PoolLoan. |
| `sync_loan()` | anyone | Reads the Loan account, updates PoolLoan repaid/defaulted and pool outstanding_principal/total_repaid. |
| `withdraw(shares)` | investor | Burns shares, pays shares × total_assets / total_shares from the free balance only. Fails if it would take lent-out capital. |
| `collect_fees()` | pool authority | Moves accrued fees (fee_bps of interest received, tracked at sync time) from the pool wallet to the fee destination Kurt sets. |

## Math and validation

- All math checked (`checked_mul`, `checked_div`, `checked_sub`). Share price and payouts round down; the pool never pays more than its free balance.
- `total_assets = wallet balance + outstanding_principal`. Share price = total_assets / total_shares. Funding never uses money owed to investors beyond the free balance: `fund_loan_from_pool` requires principal <= wallet balance.
- Fees: `fee_bps` of interest (total_due - principal actually repaid above principal) is tracked at `sync_loan` time and held in the pool until `collect_fees`. Fee must satisfy 0 <= fee_bps < 10,000.
- Withdrawals are capped at the free balance. If two investors withdraw at once, the first-come share math stays correct because shares and total_assets are recomputed from live state each time.
- Errors: `PoolPaused`, `UnauthorizedPoolAuthority`, `InvalidPoolConfig`, `BelowMinimumDeposit`, `InsufficientFreeBalance`, `NotPoolLoan`, `InvalidLoanAccount`, `NotPoolLender`, `SharesExceedPosition`, `LoanNotFundedByPool`.

## Security

- Only the pool program moves SOL out of the pool wallet, only through the instructions above, and only to the recorded investor (withdraw), the borrower (funding via the lending CPI), or the fee destination.
- Only the pool authority can fund loans or change pool settings. Only the recorded investor can withdraw their own shares.
- `sync_loan` is permissionless but only reads: it can never invent repayments — it copies `remaining` from the real `Loan` account, owner-checked.
- A loan can only be pool-funded once (PoolLoan PDA per loan). The pool wallet must be the recorded lender, so a loan funded by someone else can never be claimed as a pool loan.
- Pool pause stops deposits, funding, and withdrawals; it never freezes borrower repayments (those live in `ravf_lending`).
- No secret, key, or real fund anywhere. Devnet only.

## Tests (per Kurt's standard — LiteSVM, real program)

- Unit tests for share mint/redeem math, fee math, free-balance cap, rounding down.
- LiteSVM tests vs the compiled program: full happy path (deposit → fund → repay → sync → withdraw with profit), second investor joins at a higher share price and gets a smaller share of the same profit, partial repayment syncs correctly, withdrawal blocked while capital is lent out, non-authority funding fails, double funding of one loan fails, default write-down lowers share price equally, fee collection moves only the fee amount. Lending side exercised through the real `ravf_lending` program (CPI), not a mock.
- Build/fmt/clippy gates before handoff.

## Frontend (later ticket, not this build)

- Read-only panel on the Lending page: pool balance, free vs lent capital, share price, per-investor position, fund-loan button for the pool authority, withdraw button for the investor. No signing changes to the direct lending flow.

## Rollout (devnet only)

1. Build + LiteSVM tests pass.
2. Deploy `ravf_investor` to devnet, new program ID recorded in `Anchor.toml` (devnet section only).
3. Initialize a new lending market with authority = pool wallet PDA; open the pool; deposit test SOL; fund a test loan; repay; sync; withdraw — verify every balance on-chain.
4. No mainnet step exists. No real funds.

## Tickets (one per agent session, in order)

1. `ravf_investor` program skeleton + state + errors + unit tests (blocked on Decisions below).
2. Instructions: initialize/configure/open/deposit + LiteSVM suite.
3. `fund_loan_from_pool` CPI + `sync_loan` + `withdraw` + `collect_fees` + LiteSVM suite.
4. Devnet deploy + new market setup + on-chain happy-path verification.
5. Frontend read-only pool panel.

## Decisions needed from Kurt (build is blocked until these are set)

The build cannot start without the numbers below — they size the pool economics, and inventing them would be a placeholder, which Kurt's standard forbids.

1. **Yield split / fee (the blocking decision): fee_bps on interest.** Example only, not a proposal: Ravfia takes 1,000 bps (10%) of the interest each loan repays, investors keep the other 90%. Kurt sets the real split — and whether the fee is on interest only, or also on deposits.
2. **Minimum deposit** (example: 0.1 SOL on devnet) and whether there is a lockup or withdrawal window.
3. **Pool authority wallet** — same wallet as the market authority today, or a separate investor-pool authority? (The pool wallet PDA itself becomes the market authority; this is about who controls the pool program.)
4. **Seed capital** — who funds the first deposit and how much test SOL, so the first loan can be funded.
5. **Fee destination wallet** — where collected fees go.

## Open questions (not blocking the build)

- Should shares become an SPL token later so investors can transfer them? Current spec: no — internal ledger in v1; tokenizing is a separate decision.
- Should the pool auto-fund loans that meet set terms, or stay manual per loan? Current spec: manual, authority picks each loan.
- Should a defaulted loan's loss be covered first by the insurance pool before hitting share price? Current spec: insurance claim (if bought) pays the pool wallet and is picked up by sync; uncovered loss hits share price. Kurt can change the order before ticket 1.
