import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, CircleCheck, FileCode, FileSignature, Wallet } from 'lucide-react'
import { Site, siteStyle } from '../site'
import landingStyles from '../landing.css?url'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Ravfia · SOL loan lookup and wallet' },
      { name: 'description', content: 'Look up a Ravfia loan, check a wallet balance, and send test SOL on Solana Devnet.' },
    ],
    links: [siteStyle, { rel: 'stylesheet', href: landingStyles }],
  }),
  component: Home,
})

function Home() {
  return <Site>
    <div className="rf-landing">
      <section className="rf-wrap rf-landing-hero" aria-labelledby="rf-landing-title">
        <div className="rf-landing-intro">
          <h1 id="rf-landing-title">Check what’s left on your SOL loan</h1>
          <p>Enter a Ravfia loan address to see what’s due and when. Use the wallet to check your balance or send test SOL on Solana Devnet.</p>
          <div className="rf-actions">
            <Link className="rf-button rf-accent" to="/lending">
              Look up a loan <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <Link className="rf-button" to="/solana">
              Go to wallet <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="rf-landing-art" aria-hidden="true">
          <img src="/ravfia.jpeg" alt="" width="1024" height="1024" fetchPriority="high" />
        </div>
      </section>

      <section className="rf-landing-loan" aria-labelledby="rf-loan-steps">
        <div className="rf-wrap rf-landing-loan-grid">
          <div>
            <h2 id="rf-loan-steps">How a Ravfia loan works</h2>
            <p>Loans are funded and repaid in SOL. The loan record shows the remaining balance after each payment.</p>
          </div>
          <ol>
            <li>
              <FileSignature aria-hidden="true" />
              <div><h3>Agree on the terms</h3><p>The lender and borrower agree on the amount to repay and the due date.</p></div>
            </li>
            <li>
              <Wallet aria-hidden="true" />
              <div><h3>Fund the loan</h3><p>Both parties sign. The lender sends SOL directly to the borrower.</p></div>
            </li>
            <li>
              <CircleCheck aria-hidden="true" />
              <div><h3>Repay the lender</h3><p>Each payment reduces the balance recorded for the loan.</p></div>
            </li>
          </ol>
        </div>
      </section>

      <section className="rf-wrap rf-landing-links" aria-labelledby="rf-devnet-tools">
        <h2 id="rf-devnet-tools">Explore Ravfia on Devnet</h2>
        <ul>
          <li>
            <Link to="/solana">
              <Wallet aria-hidden="true" />
              <div><h3>Solana wallet</h3><p>Connect a browser wallet to view your balance, check transactions, and send test SOL.</p></div>
              <ArrowUpRight className="rf-landing-arrow" aria-hidden="true" />
            </Link>
          </li>
          <li>
            <Link to="/developers">
              <FileCode aria-hidden="true" />
              <div><h3>Lending program</h3><p>Find the Devnet program address and read the source code.</p></div>
              <ArrowUpRight className="rf-landing-arrow" aria-hidden="true" />
            </Link>
          </li>
        </ul>
      </section>
    </div>
  </Site>
}
