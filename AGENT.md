# Ravfina project brief

Ravfina is the display name for the RavF Rust and Anchor lending workspace. Use the telescope mark from the Brand Guidelines for the web app and README.

The lending program in `programs/ravf-lending` manages fixed-term native SOL loans. The loan PDA and outstanding balance are the source of truth. See [AGENTS.md](AGENTS.md) for verification, deployment, and contribution instructions and [SKILLS.md](SKILLS.md) for the project skill map.

The Ravfina web app lives in `apps/banking`. Run `npm --prefix apps/banking ci` from the project root, then `npm --prefix apps/banking run dev`. The dashboard overview (`/`), loan lookup (`/lending`), Solana Devnet wallet (`/solana`), and developer (`/developers`) pages share the responsive workspace shell in `apps/banking/src/site.tsx`. The shared web mark lives at `apps/banking/public/ravfia-mark.png`.

GitHub Actions builds the program and frontend on pull requests, checks finalized Solana devnet bytecode without a signer, and deploys the Worker from `main`. See the [devnet runbook](docs/wiki/Devnet-Deploy.md) for the manual program upgrade and CI credentials.

The treasury provider contracts live in `apps/banking/src/treasury`. See the [provider guide](docs/treasury-provider-contracts.md) for the Effect injection boundary and audit requirements. They are not wired into the application yet.

See [CONTRIBUTING.md](CONTRIBUTING.md) for issue and pull request guidance and [SECURITY.md](SECURITY.md) for private vulnerability reporting.
