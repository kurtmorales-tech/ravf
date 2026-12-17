<div align="center">
  <img src="apps/banking/public/ravfia-mark.png" alt="Ravfina telescope mark" width="72">
  <h1>RavF developer handoff</h1>
  <p>Mainnet-Beta release evidence and next actions.</p>
  <a href="Cargo.toml"><img alt="Stack: Rust and Anchor" src="https://img.shields.io/badge/stack-Rust%20%2B%20Anchor-blue"></a>
  <a href=".UPDATED_RULES_PLAN.md"><img alt="Mainnet status: blocked" src="https://img.shields.io/badge/mainnet-blocked-yellow"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</div>

**BLOCKED — Mainnet-Beta has not been released.** Baseline audited: `a0c97d7e4ed7914e4aa36316c8c8cb530a08fd27`. No production Pages URL, Mainnet-Beta program ID, release signature, or upgrade authority has been assigned or verified for this release. Do not substitute the devnet address or publish the project on the unrelated Pages site in the account.

- **DONE — old public surface retired.** Cloudflare showed both `workers.dev` and preview routing disabled for the retained `ravf-devnet` Worker. Fresh checks of the old `/`, `/app`, and hosted version `/developers` returned HTTP 404. The retirement patch makes legacy web CI build-only and sets both routes off.
- **BLOCKED — ClientOnboarding release.** The isolated candidate changes `apps/banking/src/routes/app.tsx`; it is not part of the retirement patch. The walkthrough adds no upload, wallet, or signing action. The TanStack/Worker bundle builds and typechecks; 29 frontend tests passed. An authorized hosted candidate and browser evidence are still required. Do not reopen the retired host to collect them.
- **BLOCKED — target architecture.** The current frontend is TanStack Start/Vite on Workers. Next.js on Pages needs a real migration, a Ravfina Pages project, deep-link checks, and a verified runtime connection to the released Mainnet program.
- **DONE — legacy artifact verification.** The pinned Anchor 1.2.2 Docker SBF build produced `target/verifiable/ravf_lending.so`. Its SHA-256 is `14e269beb7b805000a1ddcb08a53f6a4635b088332fb4202700817dd1d431ed9`; the finalized devnet bytecode matched. Three Rust unit and six LiteSVM tests passed with the exact binary at the test harness path. The locked IDL pass wrote `target/idl/ravf_lending.json` and `target/types/ravf_lending.ts`. Both describe the devnet build; neither was synced to a production frontend.
- **BLOCKED — Mainnet Anchor release.** A read-only Mainnet-Beta RPC query did not find the configured devnet address, `Etg6wfcQjXqKaKARiWQwbNfx3DjZBPcrbyrSmwnfJ3wD`. No Mainnet program ID, authority, or spend approval for this release. Keep unapproved program identities out of source and release records.

<details>
<summary><b>Full-audit release gates</b></summary>

- The current borrower/lender signer, PDA and repayment-balance checks were verified in source. There is no global pilot admission or pause. `RiskLimits` are stored but not used by funding; the program is unsecured. Decide either a truthful unsecured release or a separately implemented policy.
- Reconcile the original signature across reloads before creating a replacement. PR #29 is draft; PR #30 provides only read-only lookup. Verify a lender’s partial signature against the reviewed message before requesting a second signature. Do not include Earn in real-funds release without provider and intent verification.
- Publish artifact and IDL hashes from the reviewed pinned build; require locked tests against that exact SBF. Verify finalized deployed bytecode, ProgramData, upgrade authority, and deployment signature against the release; CI success by itself does not establish identity.
- Keep private document intake closed until encryption and 30-day inactivity deletion are proven. Terms, risk copy, and release claims require the project owner’s approved materials.

</details>

## Verify application intake separately from loan lookup

At this baseline, [`/app`](apps/banking/src/routes/app.tsx) is a Devnet overview. Its form sends a loan address to [`/lending`](apps/banking/src/routes/lending.tsx) with a GET request. It does not accept a small-business application or create a pending-review record. Finding a loan here does not prove that application intake works.

For a future authorized private-preview build, verify these steps with fictional business details only:

1. As a signed-in applicant, submit once and verify the confirmation shows **Pending review**, not approval or funding.
2. Reload and reopen the same application from a fresh authorized session. Verify the status persists and submitting again does not create a duplicate.
3. As a separate authorized reviewer, verify that the same record is in the review queue. Verify a signed-out visitor or another applicant cannot read it.
4. Record the candidate commit and the result of each check separately from the [Devnet program tests](docs/wiki/Testing.md). Until verified, report application intake and pending review as unverified. Keep document uploads closed.

## Build and verify next

1. Close the source findings, set the authorized program identity, then rebuild and rerun locked exact-artifact tests. Run SBF and IDL steps separately: forwarding the second `--` needed by SBF to the combined IDL phase makes the Rust test binary reject `--locked`. Use `anchor build --verifiable --ignore-keys --no-idl --solana-version 4.1.2 --tools-version v1.57 --arch v2 -- -- --locked`, then `anchor idl build` with explicit output paths and `-- --locked`. Sync only outputs from the approved Mainnet program build.
2. Migrate the reviewed walkthrough and core routes to Next.js/Pages and verify an authorized hosted candidate. Do not enable Mainnet transactions from a build that falls back to another cluster.
3. Verify the funded deployer, Mainnet RPC, agreed Program ID and controlled upgrade authority. Obtain explicit spend approval, then record finalized public identifiers before publishing the real-funds frontend.
