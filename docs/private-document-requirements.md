<div align="center">
  <img src="../apps/banking/public/ravfia-mark.png" alt="Ravfina telescope mark" width="72">
  <h1>Private document release requirements</h1>
  <p>Acceptance criteria for future private document handling; not a privacy notice.</p>
  <a href="../Cargo.toml"><img alt="Stack: Rust and Anchor" src="https://img.shields.io/badge/stack-Rust%20%2B%20Anchor-blue"></a>
  <a href="./wiki/Home.md"><img alt="Status: pre-launch" src="https://img.shields.io/badge/status-pre--launch-lightgrey"></a>
  <a href="../LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</div>

**Not implemented.** Ravfina does not currently accept private documents. Do not open intake or publish a retention or encryption guarantee until the controls below are verified.

- **Encrypt every document.** Keep private documents off-chain. Encrypt in transit and use authenticated envelope encryption with unique document keys and managed key protection. Enforce owner/tenant authorization for every read and write. Keep documents, plaintext keys, and sensitive metadata out of application logs, analytics, and public repos.
- **Delete after 30 days of inactivity.** Measure inactivity against the last meaningful user-initiated activity, not background jobs. Enforce deletion at the cutoff and verify it across objects, temporary copies, metadata, caches, and backups. Confirm how backups, failed deletion, and any legally required retention or holds are handled before stating a public guarantee. This rule cannot delete public Solana transaction history.
- **Separate responsibilities.** Customers must protect their credentials, wallet recovery material, and copies of documents they submit. Ravfina remains responsible for protecting the data it receives and enforcing its published controls. Never request a wallet seed phrase or private key.
- **Release evidence.** Require encryption and tenant isolation checks, a timed inactivity/deletion exercise with restore verification, documented access and recovery paths, and reviewed privacy/retention disclosures before collecting documents.
