# Lending Program

This repository describes fixed-term native SOL loans on Solana Devnet. The
on-chain program does not collect or verify application documents. A submitted
application or approval in a separate system is not an on-chain loan.

## Funding and repayment

1. The market authority and borrower both sign `fund_loan` for an unpaused
   market. The instruction transfers the principal directly from the lender to
   the borrower and initializes the loan's remaining balance to the total due.
2. Only the recorded borrower can sign `repay_loan`. A payment must be positive
   and no greater than the balance. It goes to the recorded lender. An ordinary
   wallet transfer does not update the loan. Pausing new funding does not block
   repayment.
3. Repayment includes the balance seen at review time (`expected_remaining`).
   If it no longer matches, look up the loan again and review the new amount
   before signing. If submission is uncertain, check the original signature
   before trying again.

## Verify a loan without signing

Open [Devnet loan lookup](https://ravf-devnet.anthonycabalo2.workers.dev/lending)
and enter the loan account address (PDA), not a wallet address or transaction
signature. An unsigned review or a page load is not proof of funding or
repayment. For evidence, check the transaction on Devnet and read the same
loan account again. A nonzero remaining balance indicates that the loan is not
paid off; zero is the on-chain evidence that repayment is complete.

Devnet program ID: `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`.
Use Devnet only; do not use funds with real value for verification.
