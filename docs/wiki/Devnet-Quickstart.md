# Devnet quickstart

## Run the website

Use the Node version supported by [the banking app manifest](https://github.com/kurtmorales-tech/ravf/blob/main/apps/banking/package.json). Clone the repository and run these commands from its root:

```sh
npm --prefix apps/banking ci
npm --prefix apps/banking run dev
```

Open [the local app](http://127.0.0.1:3000). You can read about lending on
`/`, look up loans on `/lending`, review Devnet wallet activity on `/solana`,
and find the program reference on `/developers`.

## Check one loan address

1. Start with a loan account address on Devnet. A wallet address and a loan
   account address are not interchangeable.
2. Enter the loan account address on the Lending page. Compare it with
   [Solana Explorer on Devnet](https://explorer.solana.com/?cluster=devnet).
3. If no loan is found, check the address and cluster before retrying. Check for
   an RPC error separately; an unavailable endpoint does not prove an account
   does not exist.

You do not need a signing key for a read-only lookup. If you choose to connect a
wallet for any test, use a separate Devnet wallet and review every prompt.
Do not paste recovery phrases or keypairs anywhere in the app.

Continue to [Loans and wallet](Loans-and-Wallet.md) or [Build and test](Build-and-Test.md).
