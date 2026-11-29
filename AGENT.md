# RavF project brief

Ravfia is the display name for the RavF Rust and Anchor lending workspace. Use [`Ravfia.jpeg`](Ravfia.jpeg) as the logo and wordmark in project materials.

The lending program in `programs/ravf-lending` manages fixed-term native SOL loans. The loan PDA and outstanding balance are the source of truth. See [AGENTS.md](AGENTS.md) for verification, deployment, and contribution instructions and [SKILLS.md](SKILLS.md) for the project skill map.

The Ravfia web app lives in `apps/banking`. Run `npm --prefix apps/banking ci` from the project root, then `npm --prefix apps/banking run dev`. The site has dedicated loan lookup (`/lending`), Solana Devnet wallet (`/solana`), and developer (`/developers`) pages. Keep `apps/banking/public/ravfia.jpeg` synchronized with the original logo.
