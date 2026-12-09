# Deployment security baseline

Ravfina is pre-launch. The existing Anchor program and banking app are **Devnet-only** systems. The retained `ravf-devnet` Worker is unpublished; keep `workersDev: false` and `previewUrls: false`. The planned Mainnet-Beta program and Next.js/Cloudflare Pages site have separate release gates in [`.UPDATED_RULES_PLAN.md`](../.UPDATED_RULES_PLAN.md). No Mainnet SOL or public lending release is authorized by these checks.

## Program release checks

1. Use a reviewed commit. Run locked Rust checks, the SBF build, `bash scripts/test-deploy-preflight.sh`, and a dependency audit. Keep the generated artifact and IDL tied to that commit. The deploy script checks the program ID against `Anchor.toml`, the Anchor CLI version, and any supplied program signer.
2. Use a dedicated funded **Devnet-only** wallet. Store `SOLANA_DEVNET_KEYPAIR` in the Actions secret store, restrict who can change it or dispatch upgrades, and never put the key in source, logs, browser variables, or chat. Keep the upgrade authority under controlled access.
3. Leave upgrades manual. The existing workflow compares finalized Devnet bytecode before offering an upgrade. Record the commit, artifact hash, program address, upgrade authority, and transaction signature. Verify the deployed program with small authorized test transactions. Keep the previous verified artifact for rollback and pause funding if behavior is unexpected.
4. Require review and passing checks on the protected branch. Treat changes to the deploy script, lockfile, workflow, and key handling as release changes.

`cargo audit` currently reports `RUSTSEC-2026-0620` for `curve25519-dalek 4.1.3` through Solana/LiteSVM **dev dependencies**. The advisory affects its AVX-512 backend on nightly Rust; the stable toolchain used here does not select that backend. The CI audit exempts only this advisory and must be revisited if the toolchain, backend, or dependency graph changes. The `serde_json` advisories were fixed by updating the lockfile to 1.0.157.

## Public website and DDoS controls

1. Do not publish the retained Worker. Before a replacement Pages release, enable the host's managed DDoS protection, WAF rules, and HTTPS redirects. If an external origin is used, require strict origin TLS and block direct origin access. Test HSTS on every affected hostname before enabling it.
2. Rate-limit expensive dynamic routes and any future server-side RPC proxy at the edge. Start with monitored limits, then tune for shared networks and real traffic; challenge or temporarily block clear abuse. Cache only safe static assets. The current loan lookup and wallet can call Solana RPC **from the browser**, so site WAF rules do not limit those calls. Choose an RPC provider with its own quotas, abuse controls, and cost alerts.
3. Set `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, and `X-Frame-Options: DENY` on the replacement Pages deployment, including static assets and error responses. Add CSRF protection to any server functions. Test a Content Security Policy with the final rendering stack before enforcing script restrictions.
4. Keep private RPC credentials on a server, never in `VITE_` or future `NEXT_PUBLIC_` variables, client bundles, or URLs. If a credentialed proxy is added, allowlist RPC methods, cap request and response sizes, set timeouts, and rate-limit by client.
5. Alert on traffic spikes, WAF blocks, origin errors, RPC failures, and unexpected costs. Verify the Pages revision and rollback path before opening public access. Use [GitHub private vulnerability reporting](../SECURITY.md) for suspected security issues.

These hosting controls require access to the actual Cloudflare zone and replacement Pages project. Repository checks and local HTTP responses do not prove they are active.
