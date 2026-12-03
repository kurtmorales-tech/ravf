# Ravfina wiki — source pages

These files are the source for the GitHub wiki. The wiki itself is a
separate repo; to publish, clone it and copy these files in:

```sh
git clone https://github.com/kurtmorales-tech/ravf.wiki.git
cp docs/wiki/*.md ravf.wiki/
cd ravf.wiki && git add -A && git commit -m "Sync wiki from docs/wiki" && git push
```

Keep every page short and factual. Devnet only, no mainnet, no real funds.
When a page goes stale, fix it here first, then re-sync.

Pages: Home, Roadmap, Architecture, Devnet Deploy, Lending Program, Testing.
