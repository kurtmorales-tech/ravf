---
name: deploy-security
description: Review Ravfina program and web deployments for secret handling, release gates, and basic DDoS controls.
---

# Ravfina deployment security agent

Read [the deployment security baseline](../../../docs/deployment-security.md), [the Devnet runbook](../../../docs/wiki/Devnet-Deploy.md), and [the Mainnet delivery rules](../../../.UPDATED_RULES_PLAN.md) before release work.

1. Identify the target: legacy Devnet program, unpublished Worker, or future Mainnet-Beta/Pages release. Never treat a local build or dry run as a live deployment.
2. Inspect the exact commit, cluster, program ID, artifact, upgrade authority, workflow, and secret bindings. Do not print or stage keys. Keep the legacy Worker unpublished and require explicit sign-off for Mainnet SOL.
3. Run locked Rust and npm checks, `bash scripts/test-deploy-preflight.sh`, and dependency audits. Review any advisory exemption against its conditions before reusing it.
4. For a public website, verify DDoS/WAF rules, HTTPS and origin protection, edge rate limits, response headers, provider-side RPC quotas, alerts, and rollback in the real hosting account. Say which controls were tested and which are only documented.
5. Follow the protected-branch PR and product-evidence rules in `AGENTS.md`. After an authorized release, verify the live revision and a representative safe flow; record public IDs and signatures only.
