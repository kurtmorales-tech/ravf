# RavF project brief

RavF is a Rust and Anchor workspace. The program lives in `programs/ravf-lending` and manages authority-owned markets and fixed-term native SOL loan funding and repayment. Use the loan PDA and outstanding balance as the source of truth. Keep development focused on the Rust program and its deployment workflow.

Use `cargo check --workspace --locked`, `cargo test --workspace --locked`, and `bash -n scripts/deploy-devnet.sh` for offline verification. Anchor's configured provider is devnet. Its local wallet path is `.secrets/devnet-keypair.json`, resolved from the repository root. The repository deploy entry point is `scripts/deploy-devnet.sh`, which deploys the built SBF artifact with `anchor program deploy --provider.cluster devnet`. The deployment runner injects `SOLANA_DEVNET_KEYPAIR` from its secret store. Keep wallet data out of source files and logs.

**Current devnet rollout:** Build and deploy the real program and frontend against Solana devnet only. Do not build prototypes or run local tests, local validators, or mainnet workflows. Verify the hosted frontend and live program on devnet; this overrides offline verification for this rollout.

**Pi frontend coordination:** Before editing `apps/banking`, use `pi-subagents` in parallel for independent work (for example, route UI and wallet/RPC integration). Keep one writer per isolated checkout; if isolation is unavailable, run parallel read-only reviews and keep one writer in the shared checkout. The lead agent integrates the changes, checks `gh auth status`, commits only finished source, pushes a branch, and uses `gh pr create` and `gh pr checks` for protected `main`. If the lead cannot push, hand off the exact commit and branch to the deployment agent; never stage shared uncommitted work as a fallback. Only the lead coordinates deployment or signed devnet checks.

Keep README.md short, simple, and playful. Group details under collapsible sections with emoji labels.

Use relevant Codex skills and prefer built-in Codex tools when available. When testing a user-facing change, open the changed page or workflow in the Codex browser tool and exercise it. Use a local browser if the Codex browser is unavailable. Save browser screenshots in the project-root `screenshots/` directory with descriptive names. Capture desktop and mobile views when the change affects responsive layout. Link the saved screenshots in the handoff and report any browser checks that could not run.

For Ravfia web design, use this project's direction in place of global design conventions. Use regular-weight sans-serif typography, `#f3f7c0` as the primary accent, and restrained motion that respects reduced-motion preferences. Give the lending, wallet, and developer workflows dedicated routes. Keep sample balances and simulated workflows out of the site.

Commit and push completed RavF changes to `kurtmorales-tech/ravf` on GitHub. Review the staged file list and keep keypairs, environment files, build outputs, and demo frontends out of source commits.
