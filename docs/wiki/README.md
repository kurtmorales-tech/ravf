<div align="center">
  <img src="../../apps/banking/public/ravfia-mark.png" alt="Ravfina telescope mark" width="72">
  <h1>Ravfina documentation</h1>
  <p>Pre-launch · programmable lending on Solana</p>
  <a href="../../Cargo.toml"><img alt="Stack: Rust and Anchor" src="https://img.shields.io/badge/stack-Rust%20%2B%20Anchor-blue"></a>
  <a href="https://ravf-devnet.anthonycabalo2.workers.dev/"><img alt="Status: pre-launch" src="https://img.shields.io/badge/status-pre--launch-lightgrey"></a>
  <a href="../../LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</div>

**[Start here](Home.md)** for what is available, what is not, and where to get help. Public lending is not open. Do not send funds or financial documents.

- [Help and reporting](Home.md#help-and-reporting)
- [How loans work](Lending-Program.md)
- [Roadmap](Roadmap.md)
- [Architecture](Architecture.md), [testing](Testing.md), and [devnet deployment](Devnet-Deploy.md)

<details>
<summary><b>Maintainer notes</b></summary>

The public site links to these repository documents. The separate GitHub wiki is not the source of truth. To sync it, review repository-relative links for compatibility and copy the reviewed pages:

```sh
git clone https://github.com/kurtmorales-tech/ravf.wiki.git
cp docs/wiki/*.md ravf.wiki/
cd ravf.wiki && git add -A && git commit -m "Sync wiki from docs/wiki" && git push
```

Keep every page short and factual. Devnet only, no mainnet, no real funds.
When a page goes stale, fix it here first, then re-sync.

</details>
