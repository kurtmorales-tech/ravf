# v0.1.0 Devnet release tag plan

**Status: not ready to tag.** This plan covers a Devnet release only. A Git tag
identifies a source revision; it does not deploy the program or open a public
site. Mainnet and real funds are out of scope.

## Before proposing a tag

1. Record the reviewed commit, pinned SBF build hash and Devnet program ID.
   Run the locked Rust checks and the legacy web build checks described in
   [Testing](wiki/Testing.md) and the [Devnet workflow](../.github/workflows/devnet.yml).
   A green workflow is not evidence that the local and deployed bytes match:
   inspect the finalized Devnet comparison result and record any mismatch.
2. Record Devnet funding, partial repayment and final repayment evidence
   for the same loan account. Use the loan PDA and its finalized outstanding
   balance, not the borrower wallet balance. Existing evidence may be reused
   if its revision and scope are clear; do not sign or move funds for this checklist.
3. If the release is to include a web experience, require an authorized
   replacement host and browser evidence on that exact revision before
   claiming it is available. The retired `ravf-devnet` Worker must stay unpublished.
   A build-only run or local preview does not satisfy this gate.
4. Prepare release notes with the exact commit, verified program and web
   scope, evidence links, and remaining limitations. No live lending,
   deposit, or Mainnet claims. See the [developer handoff](../DEV_HANDOFF.md)
   for the replacement hosting and production release gates.

## Tag and rollback decisions

- Ask the owner to approve the exact revision and scope before creating
  a tag or GitHub release. Do not tag if a required check is unverified.
- A program-only release must be explicitly scoped as such and must not
  list a hosted app. Do not reopen the old Worker to satisfy the web gate.
- Do not invoke a signed upgrade or revert a deployed program as part of
  tagging. Those are separate decisions. For an authorized replacement site,
  use only that host's approved rollback path.
