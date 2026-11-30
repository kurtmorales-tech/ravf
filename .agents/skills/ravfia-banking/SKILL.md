---
name: ravfia-banking
description: Develop and verify the Ravfia Solana Devnet banking website in apps/banking.
---

# Ravfia banking

Use this skill for changes to the site, wallet, or loan lookup in `apps/banking`.

## Workflow

1. Work from the existing checkout at the repository root. Run `npm ci --prefix apps/banking` when dependencies are missing or the lockfile changes.
2. Keep the lending, wallet, and developer workflows on their existing dedicated routes. Use real Solana Devnet data; do not add sample balances or simulated transactions to the site.
3. Keep wallet signing tied to the reviewed transaction bytes. Check wallet identity and account again before broadcasting. Keep amounts in integer lamports until display.
4. Wallet history uses `getTransactionsForAddress` with associated token accounts, cursor pages, and time sorting. If the RPC provider does not support that method, show the recent address activity fallback honestly. `VITE_SOLANA_RPC_URL` is public in the browser bundle; use only a browser-safe Devnet endpoint without a secret key in its URL.
5. Use regular weight sans-serif text, `#f3f7c0` as the primary accent, and restrained motion that respects reduced motion preferences.
6. Run `npm --prefix apps/banking run typecheck`, `npm --prefix apps/banking test`, and `npm --prefix apps/banking run build`.
7. For user-facing changes, start `npm --prefix apps/banking run dev`, open the changed route in a browser, and exercise the affected flow. Capture desktop and mobile screenshots in `screenshots/` when layout changes. Report any browser check that cannot run.

Keep credentials, wallet keypairs, generated builds, and screenshots out of source commits unless screenshots are explicitly requested as deliverables. Review staged files before committing.
