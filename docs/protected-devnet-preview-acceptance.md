# Protected Devnet preview acceptance checklist

Use this checklist for a new, authorized **read-only loan lookup preview**.
Do not reopen the retired Worker. The [release rules](../.UPDATED_RULES_PLAN.md)
and [developer handoff](../DEV_HANDOFF.md) cover Mainnet separately.

## Prepare the review

Record the candidate commit, deployment revision, and expected Devnet
cluster. Obtain the authorized preview URL. List every configured address
that might serve the candidate, including custom domains and preview
aliases, if present. Mark disabled addresses separately. A pass on one
host does not cover another.

Choose a known paid-off loan and a valid-format absent loan address. Use
public Devnet data only. Verify unavailable-RPC behavior in isolation if
it cannot be checked safely on the candidate.

## Verify in a browser

| Check | Required result |
| --- | --- |
| Signed out | In a fresh browser, open the entry page and direct loan lookup URL on each address. Active hosts must require sign-in before serving loan details. Disabled hosts must not serve the app. |
| Authorized viewer | On desktop and mobile, open the direct lookup URL and refresh. Keyboard users can reach the lookup and read its result. |
| Known paid-off loan | Shows zero outstanding and paid off. Cross-check both fields with the same finalized Devnet loan account. |
| Valid-format absent address | Shows not found, not zero outstanding or paid off. |
| RPC unavailable | Shows temporarily unavailable, not missing or paid off. Label isolated evidence as such. |
| Read-only scope | No wallet connection, funding, repayment, signature, or upload control is offered. Do not attempt a transaction. |

An HTTP status alone is not a pass. A sign-in page can return HTTP 200;
inspect which page was served. If the candidate presents transaction
controls, mark the read-only check as failed even if nobody uses them.

## Record the result

For each address, record the browser state and result: **Verified**,
**Failed**, or **Not checked**. Link evidence from the authorized release
notes with the candidate commit and revision. Do not put restricted
addresses, private identity details, cookies, or keys in public reports.

Keep the hosted preview blocked if a required check failed or remains
unverified. An offline result is not hosted proof, and this checklist
does not establish Mainnet or production readiness.
