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
          <h1 id="rf-landing-title">See where your loan stands.</h1>
          <p>Look up a Ravfia loan to see the amount due and when it’s due, straight from Solana Devnet.</p>
          <form className="rf-landing-search" method="get" action="/lending" aria-label="Loan lookup">
            <label className="rf-landing-sr" htmlFor="home-loan">Solana loan address</label>
            <input id="home-loan" name="loan" required maxLength={44} autoComplete="off" spellCheck={false} placeholder="Enter a Solana loan address" />
            <button className="rf-button rf-accent" type="submit">
              Look up loan <ArrowRight size={18} aria-hidden="true" />
            </button>
          </form>
        </div>
        <div className="rf-landing-feature">
          <div className="rf-landing-feature-copy">
            <h2>From funding to repayment.</h2>
            <p>One loan record shows the original terms, the due date, and the balance after each payment.</p>
            <a href="#rf-loan-steps">How it works <ArrowRight size={17} aria-hidden="true" /></a>
          </div>
          <div className="rf-landing-feature-art" aria-hidden="true">
            <div className="rf-landing-symbol"><img src="/ravfia-mark.png" alt="" width="256" height="256" /></div>
          </div>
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
