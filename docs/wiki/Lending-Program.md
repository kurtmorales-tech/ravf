# Lending Program

Devnet only. No credit check. Proof is bank statements or invoices.

## How a loan works

1. The lender (market authority) funds a loan with `fund_loan`. SOL moves
   straight from the lender to the borrower.
2. The borrower repays with `repay_loan`, up to the remaining balance.
   Ordinary wallet transfers do not repay a loan.
3. The `Loan` account holds the outstanding balance. That balance is the
   source of truth, not any frontend display.

## Rules

- Fixed-term native SOL loans. No collateral, no credit scoring, no KYC.
- Loans are unsecured until the insurance pool ships (see Roadmap).
- Program ID (devnet): `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`.
- Never mainnet, never real funds.
