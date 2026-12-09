# Ravfina project brief

RavF is a Rust and Anchor workspace. The program lives in `programs/ravf-lending` and manages authority-owned markets and fixed-term native SOL loan funding and repayment. Use the loan PDA and outstanding balance as the source of truth. Keep development focused on the Rust program and its deployment workflow.

Use `cargo check --workspace --locked`, `cargo test --workspace --locked`, and `bash -n scripts/deploy-devnet.sh` for offline verification. Anchor's configured provider is devnet. Its local wallet path is `.secrets/devnet-keypair.json`, resolved from the repository root. The repository deploy entry point is `scripts/deploy-devnet.sh`, which deploys the built SBF artifact with `anchor program deploy --provider.cluster devnet`. The deployment runner injects `SOLANA_DEVNET_KEYPAIR` from its secret store. Keep wallet data out of source files and logs.

**Mainnet and onboarding:** Follow [`.UPDATED_RULES_PLAN.md`](.UPDATED_RULES_PLAN.md) for the Next.js/Pages and Mainnet-Beta target, async review, privacy, and release gates. The existing program and workspace are legacy devnet systems. Run tests only in an isolated, authorized environment; the retired Worker must stay unpublished and no Mainnet SOL may be spent without explicit sign-off.

**Pi frontend coordination:** Before editing `apps/banking`, use `pi-subagents` in parallel for independent work (for example, route UI and wallet/RPC integration). Keep one writer per isolated checkout; if isolation is unavailable, run parallel read-only reviews and keep one writer in the shared checkout. The lead agent integrates the changes, checks `gh auth status`, commits finished source and reviewed screenshots, pushes a branch, and uses `gh pr create` and `gh pr checks` for protected `main`. If the lead cannot push, hand off the exact commit and branch to the deployment agent; never stage shared uncommitted work as a fallback. Only the lead coordinates deployment or signed devnet checks.

Keep README.md short, simple, and playful. Group details under collapsible sections with emoji labels.

## Product evidence for every pull request

Every human or agent who changes the product must capture evidence of their own changes. The PR lead collects the evidence and checks that it covers all changed workflows. For changes with no user-visible effect, write `Product evidence: not applicable` and explain why in the PR.

1. **Exercise the real app.** Open the changed pages in the Codex browser, or another browser if Codex is unavailable. During the devnet rollout, use the hosted devnet app. Capture the changed states, not just the homepage. Include desktop and mobile when the layout or interaction is responsive.
2. **Compress and commit screenshots.** Use readable WebP or optimized PNG files with descriptive names under `screenshots/<change>/`. Check the compressed files at viewing size. Stage them with the change they show, and embed or link the same committed files in the PR with short captions. Link them in the handoff too. Do not commit raw captures or browser artifacts.
3. **Post a short walkthrough in the PR.** Record the actual app and upload a compressed MP4 to the PR, or link an approved recording that reviewers can open. Start by opening the app in a browser. Show sign-in or wallet connection with a dedicated devnet test account if the app supports it, then scroll through the relevant pages and click every button in the demonstrated workflow slowly enough for reviewers to see each result. Aim for 1–2 minutes; use labeled clips if needed. Show destructive or signing controls without confirming them unless explicitly authorized on devnet. Report any skipped actions, blocked flows, or checks that could not run.
4. **Review before staging or uploading.** Use a clean browser profile and capture only the app. Inspect each exported image and play the entire video. Never include private keys, seed phrases, wallet backups, passwords, tokens, recovery codes, personal data, or secret-bearing URLs. Pause or stop recording for any credential entry. If a secret appears, discard the raw capture and re-record; never stage or upload it.

For Ravfina web design, use this project's direction in place of global design conventions. Use regular-weight sans-serif typography, `#f3f7c0` as the primary accent, and restrained motion that respects reduced-motion preferences. Give the lending, wallet, and developer workflows dedicated routes. Keep sample balances and simulated workflows out of the site.

Commit and push completed RavF changes to `kurtmorales-tech/ravf` on GitHub. Review the staged file list and keep keypairs, environment files, build outputs, and demo frontends out of source commits.
