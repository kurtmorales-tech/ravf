import { useState } from 'react'
import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, Check, Copy } from 'lucide-react'
import { Site, siteStyle } from '../site'
import { programAddress } from '../banking/solana'
import docsStyle from '../documentation.css?url'

export const Route = createFileRoute('/developers')({
  head: () => ({
    meta: [
      { title: 'Guides and documentation · Ravfia' },
      { name: 'description', content: 'Connect your Devnet wallet, understand loan records, inspect RVCN and RFCN, and build with the Ravfia lending program.' },
    ],
    links: [siteStyle, { rel: 'stylesheet', href: docsStyle }],
  }),
  component: Developers,
})

const sections = [
  ['start', 'Choose your workspace'],
  ['wallet-guide', 'Use your Devnet wallet'],
  ['loans-guide', 'Understand a loan'],
  ['tokens-guide', 'RVCN and RFCN'],
  ['permissions-guide', 'Understand permissions'],
  ['build-guide', 'Build and verify'],
  ['program-guide', 'Program reference'],
] as const

const webCommands = 'cd apps/banking\nnpm ci\nnpm run typecheck\nnpm test\nnpm run build\nnpm run dev'
const startCommands = 'cd apps/banking\nnpm run build\nHOST=0.0.0.0 PORT=3000 npm start'
const rustCommands = 'cargo check --workspace --locked\ncargo test --workspace --locked\nbash -n scripts/deploy-devnet.sh'

function CopyButton({ value, label }: { value: string; label: string }) {
  const [message, setMessage] = useState('')
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('Copied')
    } catch {
      setMessage('Select the text to copy it manually.')
    }
  }
  return <span className="rf-doc-copy">
    <button className="rf-button" type="button" onClick={() => void copy()} aria-label={label}>
      {message === 'Copied' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
      {message === 'Copied' ? 'Copied' : 'Copy'}
    </button>
    <span role="status" className="rf-doc-copy-status">{message}</span>
  </span>
}

function CommandBlock({ commands, label }: { commands: string; label: string }) {
  return <div className="rf-doc-code">
    <div><span>{label}</span><CopyButton value={commands} label={`Copy ${label.toLowerCase()}`} /></div>
    <pre tabIndex={0} aria-label={label}><code>{commands}</code></pre>
  </div>
}

function Developers() {
  return <Site>
    <section className="rf-page rf-doc-hero">
      <div className="rf-wrap">
        <p className="rf-doc-eyebrow">Ravfia guides</p>
        <h1>Clarity at every step.</h1>
        <p>Start with your wallet, follow a loan, or understand the permissions behind a token.</p>
      </div>
    </section>
    <div className="rf-wrap rf-doc-layout">
      <aside className="rf-doc-index">
        <nav aria-label="On this page">
          <p>On this page</p>
          {sections.map(([id, label]) => <a key={id} href={`#${id}`}>{label}</a>)}
        </nav>
      </aside>
      <div className="rf-doc-body">
        <section id="start" aria-labelledby="start-title">
          <h2 id="start-title">Choose your workspace</h2>
          <p>The wallet and loan tools use Solana Devnet, a network for testing with test SOL. Token reference pages inspect the existing RVCN and RFCN addresses on Solana mainnet.</p>
          <div className="rf-doc-route-grid">
            <Link to="/solana"><span>Devnet wallet</span><p>Connect, inspect your balance, and send test SOL.</p><ArrowRight size={19} aria-hidden="true" /></Link>
            <Link to="/lending"><span>Loan lookup</span><p>Read a loan’s due date and outstanding balance.</p><ArrowRight size={19} aria-hidden="true" /></Link>
            <Link to="/tokens"><span>RVCN and RFCN</span><p>Inspect the two token mints on mainnet.</p><ArrowRight size={19} aria-hidden="true" /></Link>
          </div>
        </section>

        <section id="wallet-guide" aria-labelledby="wallet-title">
          <h2 id="wallet-title">Use your Devnet wallet</h2>
          <ol className="rf-doc-steps">
            <li><h3>Connect your account</h3><p>Unlock a browser wallet that supports Solana Devnet. Open the wallet page, select the wallet, and approve the connection. Choose your Devnet account.</p></li>
            <li><h3>Check the available balance</h3><p>Ravfia loads the selected account’s balance and recent activity. Obtain test SOL through your wallet or the Solana faucet when you need funds for a transfer and its network fee.</p></li>
            <li><h3>Review a transfer</h3><p>Enter the recipient’s Solana address and an amount. Review the destination, amount, and estimated fee after the network simulation succeeds.</p></li>
            <li><h3>Approve and follow the result</h3><p>Your wallet asks you to sign the reviewed transaction. Ravfia checks the returned transaction before broadcasting and follows its confirmation status. Open its Explorer link to inspect the chain record.</p></li>
          </ol>
          <div className="rf-doc-note"><h3>If confirmation is delayed</h3><p>A missing network response can occur after submission. Check the displayed transaction signature in Explorer before trying another transfer, so you avoid paying twice.</p></div>
          <div className="rf-doc-links"><Link to="/solana">Open wallet <ArrowRight size={16} aria-hidden="true" /></Link><a href="https://faucet.solana.com/" target="_blank" rel="noreferrer">Solana test SOL faucet <ArrowUpRight size={16} aria-hidden="true" /></a></div>
        </section>

        <section id="loans-guide" aria-labelledby="loans-title">
          <h2 id="loans-title">Understand a loan</h2>
          <p>Enter the address of a Ravfia loan account on the loan lookup page. The account must belong to the configured Ravfia program and contain its loan record.</p>
          <dl className="rf-doc-glossary">
            <div><dt>Amount borrowed</dt><dd>The SOL transferred from the lender to the borrower when the loan was funded.</dd></div>
            <div><dt>Original amount to repay</dt><dd>The total repayment both parties agreed to when the loan was created.</dd></div>
            <div><dt>Remaining balance</dt><dd>The unpaid amount currently recorded on-chain. Each accepted repayment reduces it.</dd></div>
            <div><dt>Due date</dt><dd>The repayment date recorded in the agreement, displayed in UTC. The program accepts late repayments.</dd></div>
          </dl>
          <p>The lending program requires both parties to sign funding. Repayment goes to the recorded lender and includes the expected outstanding balance, protecting against a payment based on an outdated loan record.</p>
          <Link className="rf-doc-text-link" to="/lending">Look up a loan <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>

        <section id="tokens-guide" aria-labelledby="tokens-title">
          <h2 id="tokens-title">RVCN and RFCN</h2>
          <p>Each token has its own mint address. Use that full address to identify a token in a wallet or block explorer. The token page requests current mint data and recent mint activity from mainnet.</p>
          <div className="rf-doc-token-address"><h3>RVCN</h3><code>RavyJd7ebNizqH7qnga7a89uRVh4p4LsJ4x4ynifpHD</code></div>
          <div className="rf-doc-token-address"><h3>RFCN</h3><code>257s5U9CnPXDFUbZEbc1YHWis6Ef5yCEpDRpE7iLGmCw</code></div>
          <p>Check the page’s verification status and observation time before relying on a value. An unavailable or stale response leaves the current state unverified. Recent mint activity lists transactions referencing the mint address; a wallet’s token transfers can reference its token accounts.</p>
          <Link className="rf-doc-text-link" to="/tokens">Inspect the tokens <ArrowRight size={16} aria-hidden="true" /></Link>
        </section>

        <section id="permissions-guide" aria-labelledby="permissions-title">
          <h2 id="permissions-title">Understand permissions</h2>
          <dl className="rf-doc-glossary">
            <div><dt>Mint authority</dt><dd>Permission to create more units. Revoking it permanently prevents future minting. Holders can still burn units, reducing total supply.</dd></div>
            <div><dt>Freeze authority</dt><dd>Permission to freeze or thaw token accounts. Revocation is permanent. Existing frozen accounts require careful review before this permission is removed.</dd></div>
            <div><dt>Metadata authority</dt><dd>Permission to edit a token’s identity information, such as its name and artwork location. This is checked separately from mint and freeze authority.</dd></div>
            <div><dt>Content address</dt><dd>An address derived from a file’s contents, such as an IPFS identifier. Changing the file changes its identifier. Keeping the file available still requires reliable storage.</dd></div>
          </dl>
          <p>Token extensions can add controls such as transfer fees or delegates. Related programs can have upgrade authorities. Review those controls and verify metadata before describing the whole system as immutable.</p>
        </section>

        <section id="build-guide" aria-labelledby="build-title">
          <h2 id="build-title">Build and verify</h2>
          <p>From the repository root, use Node.js 22.12 or later to install the web application, check its types, run its tests, and build it.</p>
          <CommandBlock commands={webCommands} label="Web application commands" />
          <p>The development server prints its local address. In a cloud environment, use a configured HTTP preview for access from your own browser.</p>
          <CommandBlock commands={startCommands} label="Serve the built application" />
          <p>The server serves compiled pages and assets. Its <code>/health</code> endpoint reports process liveness. Live balances and transactions also require access to the configured Solana RPC endpoints.</p>
          <p>On managed Cloud machines using Node.js 24, set <code>NODE_USE_ENV_PROXY=1</code> when starting the server to use the environment’s configured network proxy.</p>
          <p>For the lending program, use Rust 1.89 or later, Anchor 1.2.2, and Solana SBF tools. Run these checks from the repository root.</p>
          <CommandBlock commands={rustCommands} label="Lending program checks" />
          <p>Devnet deployment requires its controlling signer and a funded devnet wallet. The repository deployment script reads the wallet through the deployment environment’s secret store.</p>
          <a className="rf-doc-text-link" href="https://github.com/kurtmorales-tech/ravf/blob/main/scripts/deploy-devnet.sh" target="_blank" rel="noreferrer">Read the deployment script <ArrowUpRight size={16} aria-hidden="true" /></a>
        </section>

        <section id="program-guide" aria-labelledby="program-title">
          <h2 id="program-title">Program reference</h2>
          <p>The repository configures this lending program address for Solana Devnet. Inspect its account on Explorer to confirm its current deployment state.</p>
          <div className="rf-doc-program"><code>{programAddress}</code><CopyButton value={programAddress} label="Copy Devnet program address" /></div>
          <div className="rf-doc-links">
            <a href={`https://explorer.solana.com/address/${programAddress}?cluster=devnet`} target="_blank" rel="noreferrer">Devnet Explorer <ArrowUpRight size={16} aria-hidden="true" /></a>
            <a href="https://github.com/kurtmorales-tech/ravf/tree/main/programs/ravf-lending" target="_blank" rel="noreferrer">Program source <ArrowUpRight size={16} aria-hidden="true" /></a>
          </div>
        </section>
      </div>
    </div>
  </Site>
}
