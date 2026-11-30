---
name: ravf-program
description: Build, test, and prepare deployment of the RavF Anchor lending program.
---

# RavF program

Use this skill for changes to `programs/ravf-lending` or `scripts/deploy-devnet.sh`.

1. Work in the existing repository checkout. Preserve `declare_id!` and the matching address in `Anchor.toml`; do not create a Git worktree unless requested.
2. Keep loan PDA state and `remaining` as the source of truth. Verify signer, ownership, seed, and amount checks for any instruction change.
3. Run `cargo check --workspace --locked`, `cargo test --workspace --locked`, and `bash -n scripts/deploy-devnet.sh`.
4. Build with `cargo build-sbf --manifest-path programs/ravf-lending/Cargo.toml --arch v2 --tools-version v1.57`. Run `mkdir -p target/idl`, then generate `target/idl/ravf_lending.json` with `anchor idl build --program-name ravf_lending --provider.cluster devnet --out target/idl/ravf_lending.json`. Anchor 1.2.2 `anchor build` can sync to a generated signer and rewrite tracked IDs when the matching signer is absent; inspect `git diff` after any Anchor command.
5. Deploy only when a funded Devnet wallet and the correct program signer or upgrade authority are available. Use `scripts/deploy-devnet.sh`. Keep wallet JSON and keypair files out of source and logs.

Review the staged file list before committing. Never include keys or build outputs.
