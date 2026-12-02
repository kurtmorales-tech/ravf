# Loans and wallet

## Funding and repayment

1. The lender creates a market and enables funding.
2. Both parties sign `fund_loan` with the agreed principal, total due, due date
   and loan ID. Principal goes directly from the lender to the borrower.
3. The borrower signs `repay_loan` with an amount and the last observed balance.
   The program checks the expected balance and sends payment to the recorded
   lender. Partial and late repayments are supported. Pausing new funding does
   not pause repayments.

On-chain amounts use lamports. One SOL is one billion lamports. These loans are
unsecured. The instructions above describe the program, not a promise that
each transaction can be initiated from the web interface.

## Read a loan

The Lending page looks up a loan by its account address. Confirm you are on
Devnet, and match the address when checking an Explorer result. A loan view is
not a signed transaction. For a transaction you sent, inspect the signature and
confirmation separately.

## Wallet history

Wallet history can include associated token-account activity when the Devnet
RPC supports `getTransactionsForAddress`. Other providers fall back to recent
address activity. That view is not guaranteed to include the full history.

Back to [Devnet quickstart](Devnet-Quickstart.md) or [Architecture](Architecture.md).
