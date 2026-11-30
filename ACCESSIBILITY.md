<div align="center">
  <img src="apps/banking/public/ravfia-mark.png" alt="Ravfia telescope logo" width="64">
  <h1>Ravfia accessibility statement</h1>
  <p>What we aim to support, how to report a barrier, and what contributors should test.</p>
  <a href="apps/banking/package.json"><img alt="Stack: React web app" src="https://img.shields.io/badge/stack-React%20web%20app-414532"></a>
  <a href="Anchor.toml"><img alt="Network: Solana Devnet" src="https://img.shields.io/badge/network-Solana%20Devnet-414532"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-414532"></a>
</div>

## Our goal

We aim for [WCAG 2.2 Level AA](https://www.w3.org/TR/WCAG22/) for the Ravfia web app and project documentation. Our priorities are keyboard operation, visible focus, understandable labels and errors, and readable layouts when zoomed or viewed on mobile. This is a goal, not a claim of conformance. We have not published an accessibility audit or a verified browser and assistive technology support matrix.

## Scope and known limitations

- **Desktop and mobile web:** The statement covers loan lookup, the wallet page, and developer documentation. Desktop and mobile browsers are in scope; individual browser and assistive technology combinations are not yet verified. There is no native app in this repository.
- **Wallet handoff:** Connecting and signing can open an interface controlled by a third-party wallet. Ravfia cannot change its accessibility. If the handoff blocks you, you can still look up a loan by address on the loan page without connecting a wallet. This workaround does not let you sign a transaction.
- **Terminal and tooling:** The build and deployment documentation is in scope. We have not evaluated third-party command-line tools for assistive technology compatibility.

## Report a barrier

[Open an accessibility report](https://github.com/kurtmorales-tech/ravf/issues/new?template=accessibility.yml). Tell us the task you were trying to complete, where you got stuck, and what you expected. Browser, device, wallet, and assistive technology details help, but are optional. Reports are public: never share a seed phrase, private key, credentials, or personal transaction details.

If the form itself is a barrier, use the [plain GitHub issue form](https://github.com/kurtmorales-tech/ravf/issues/new) and put “Accessibility” in the title. Maintainers should acknowledge reports, prioritize blocked tasks, and share a workaround when one is available. We welcome feedback and testing from people who use assistive technology.

## Before merging UI changes

1. Complete the changed flow with only a keyboard. Check visible focus, its order, and where focus returns after dismissing menus or dialogs.
2. Check labels, errors, and dynamic updates with a screen reader. Record the browser and assistive technology used.
3. Check reflow at 200% browser zoom and on a narrow viewport. Check contrast and reduced-motion behavior where applicable.
4. Scan the changed pages with an accessibility tool such as [axe DevTools](https://www.deque.com/axe/devtools/). Record the results and any checks you could not run in the pull request. Automated checks do not replace manual testing.

For documentation, use descriptive links, a logical heading order, and text alternatives for meaningful images. See the [contributing guide](CONTRIBUTING.md) and [Open Source Guides accessibility best practices](https://opensource.guide/accessibility-best-practices-for-your-project/).
