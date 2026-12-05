# v0.1.0 release tag plan

Scope: first tagged devnet release of Ravfina. Devnet only, no mainnet,
no real funds.

## What goes in v0.1.0

- Lending program `fund_loan` / `repay_loan` on devnet.
- Wallet and lending site, including the fund and repay panels once merged.
- Repo standards from this branch: labels, issue templates, wiki pages.
- Brand/ravfina redesign merged to `main`.

## Preconditions (all must be true)

1. Site fund and repay panels merged to `main`.
2. Brand/ravfina merged to `main`, Worker build workflow retained.
3. Devnet pilot passed: fund + repay exercised end to end on live devnet.
4. No open `blocked` or `needs-decision` item in the v0.1.0 scope.
5. `CHANGELOG.md` has a `v0.1.0` section (Unreleased entries moved under it).

## Tag and release steps

1. Freeze `main`. No merges until the tag is cut.
2. Update `CHANGELOG.md`, commit on `main`.
3. Cut an annotated tag: `git tag -a v0.1.0 -m "Ravfina v0.1.0 (devnet)"`,
   then `git push origin v0.1.0`.
4. Create the GitHub release from the tag. Notes: what shipped, program ID,
   devnet Worker URL, known limits (unsecured loans, insurance pool not
   built yet), rollback note.
5. Verify the tagged commit deployed: open the hosted devnet app and check
   the lending page and program ID.
6. Announce in the release notes that this is devnet only.

## Rollback

- Frontend: redeploy the previous Worker version.
- Program: do not roll back by redeploying old bytecode unless Kurt
  approves it. The tagged program stays until a fix ships.

## Versioning after v0.1.0

Semver. Patch for fixes, minor for new features (insurance pool,
investor pool, Corporate Cards each get a minor bump when they land on
devnet). No v1.0.0 until mainnet is in scope, which it is not.
