# Lending Program

**Devnet only.** Ravfina is not accepting loan applications, real funds, bank statements, or invoices.

## How a loan works

1. The market authority is the lender. Both lender and borrower sign `fund_loan`; test SOL moves directly from the lender to the borrower.
2. The borrower repays with `repay_loan`, up to the remaining balance.
   Ordinary wallet transfers do not repay a loan.
3. The `Loan` account holds the outstanding balance. That balance is the
   source of truth, not any frontend display.

## Verify a completed Devnet loan without signing

Use an existing loan that is approved for review. Record the loan account address
(the loan PDA), not the borrower's wallet or a transaction signature.

1. Select **Devnet** in Solana Explorer. Find the funding and repayment
   signatures in the loan account's history. For each, check that the
   transaction is finalized and succeeded, targets the program ID below, and
   includes the same loan account. The instruction names are `FundLoan` and
   `RepayLoan`. A generic SOL transfer is not repayment evidence.
2. Read the loan account on Devnet at finalized commitment. Confirm its owner
   is the lending program, decode it as a `Loan` with the reviewed program IDL,
   and read `remaining` in lamports. The original amount due is
   `terms.total_due`, not necessarily the principal. A finalized receipt proves
   that payment succeeded; a zero `remaining` proves this loan is paid in full.
3. For the browser check, use an authorized preview of `/lending` and enter the
   same loan address. It should show the same balance and **Paid in full** at
   zero, without connecting a wallet. If no preview is available, mark the
   browser check unverified. Do not bring the retired Worker back online.

Record the cluster, loan account, finalized signatures and remaining balance.
This verifies the on-chain Devnet loan only, not application intake or Mainnet.

## Rules

- The devnet program records unsecured, fixed-term native SOL loans. It does not perform identity verification, credit scoring, collateral enforcement, or insurance.
- Market configuration stores loan-to-value and liquidation parameters, but the current lending instructions do not enforce them.
- Program ID (devnet): `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`.
- No mainnet lending or real funds. See [availability and help](Home.md).
