# Architecture

| Area | Location | Responsibility |
| --- | --- | --- |
| Website | [`apps/banking`](https://github.com/kurtmorales-tech/ravf/tree/main/apps/banking) | Public interface and wallet views, built with React, TanStack and Vite. |
| Lending program | [`programs/ravf-lending`](https://github.com/kurtmorales-tech/ravf/tree/main/programs/ravf-lending) | Market state, funding and repayments on Solana Devnet. |
| Treasury interfaces | [`apps/banking/src/treasury`](https://github.com/kurtmorales-tech/ravf/tree/main/apps/banking/src/treasury) | Types, tests and an adapter base for future provider integrations. |

The website can read Devnet account data through RPC. The program enforces
loan state and controls what signed funding and repayment instructions can do.
Treasury interfaces describe how future integrations would plug in. They do
not provide a live ledger, linked bank accounts, card issuance, or a live
transaction service.

See [Treasury provider contracts](https://github.com/kurtmorales-tech/ravf/blob/main/docs/treasury-provider-contracts.md)
for the adapter boundary and [Loans and wallet](Loans-and-Wallet.md) for the
program flow.
