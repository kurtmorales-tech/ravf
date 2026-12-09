# Lending Program

**Devnet only.** Ravfina is not accepting loan applications, real funds, bank statements, or invoices.

## How a loan works

1. The market authority is the lender. Both lender and borrower sign `fund_loan`; test SOL moves directly from the lender to the borrower.
2. The borrower repays with `repay_loan`, up to the remaining balance.
   Ordinary wallet transfers do not repay a loan.
3. The `Loan` account holds the outstanding balance. That balance is the
   source of truth, not any frontend display.

## Rules

- The devnet program records unsecured, fixed-term native SOL loans. It does not perform identity verification, credit scoring, collateral enforcement, or insurance.
- Market configuration stores loan-to-value and liquidation parameters, but the current lending instructions do not enforce them.
- Program ID (devnet): `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`.
- No mainnet lending or real funds. See [availability and help](Home.md).
