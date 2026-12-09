# Roadmap

**Pre-launch.** The public site is informational. Development flows use devnet only; real funds are not accepted. See [current availability](Home.md).

## Phase 1 — Foundation: done

Repo, Anchor lending program, wallet and lending site, devnet deploy
workflow, community files (README, CONTRIBUTING, SECURITY, Code of Conduct).

## Phase 2 — Build: current

- Lending program `fund_loan` / `repay_loan`: on `main`, devnet only.
- Wallet and lending site: on `main`, devnet only.
- Site funding and repayment panels are available in the devnet workspace. The public homepage does not offer lending or wallet actions.
- Insurance pool: spec drafted, no code. Blocked on Kurt: premium rate,
  coverage cap, grace period, who seeds the pool and how much test SOL,
  pool authority wallet.
- Investor pool: spec drafted, no code. Blocked on Kurt: pool terms.
- Corporate Cards: spec drafted, no code. Blocked on Kurt: card terms.

## Phase 3 — Partners and pilot

- Partner outreach drafts (banks, funder, insurance backer), shown to Kurt
  before any send.
- Planned devnet pilot with dedicated test wallets. Test funding must be coordinated by the project owner; do not send real funds.

## Phase 4 — Audit and launch

- Review security, operational controls, and applicable legal requirements before a real-funds release. Devnet pilot sign-off and the proposed v0.1.0 tag (see [tag plan](../release-v0.1.0-tag-plan.md)) are not launch authorization.
