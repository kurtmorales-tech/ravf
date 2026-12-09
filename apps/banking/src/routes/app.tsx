import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, CircleCheck, FileCode, FileSignature, Wallet } from 'lucide-react'
import { Site, siteStyle } from '../site'
import landingStyles from '../landing.css?url'

export const Route = createFileRoute('/app')({
  head: () => ({
    meta: [
      { title: 'Ravfina · SOL loan lookup and wallet' },
      { name: 'description', content: 'Look up a Ravfina loan, check a wallet balance, and send test SOL on Solana Devnet.' },
    ],
    links: [siteStyle, { rel: 'stylesheet', href: landingStyles }],
  }),
  component: Home,
})

function Home() {
  return <Site>
    <section className="rf-page" aria-labelledby="rf-overview">
      <h1 id="rf-overview">Overview</h1>
      <p>Look up a loan, manage a wallet, or explore the Ravfina program on Solana Devnet.</p>
    </section>

    <div className="rf-overview-tools">
      <a className="rf-panel rf-tool" href="#rf-find-loan">
        <FileSignature aria-hidden="true" /><h2>Loan lookup</h2><p>See terms, the due date, and the remaining balance.</p><ArrowRight className="rf-tool-arrow" aria-hidden="true" />
      </a>
      <Link className="rf-panel rf-tool" to="/solana">
        <Wallet aria-hidden="true" /><h2>Solana wallet</h2><p>Connect a wallet, view activity, and send test SOL.</p><ArrowRight className="rf-tool-arrow" aria-hidden="true" />
      </Link>
      <Link className="rf-panel rf-tool" to="/developers">
        <FileCode aria-hidden="true" /><h2>Lending program</h2><p>Find the program address and read the source code.</p><ArrowRight className="rf-tool-arrow" aria-hidden="true" />
      </Link>
    </div>

    <div className="rf-overview-panels">
      <section className="rf-panel rf-loan-panel" aria-labelledby="rf-find-loan">
        <h2 id="rf-find-loan" tabIndex={-1}>Find a Ravfina loan</h2>
        <p>Read the loan record directly from Solana Devnet. No wallet connection needed.</p>
        <form className="rf-form" method="get" action="/lending">
          <label htmlFor="home-loan">Loan address</label>
          <input id="home-loan" name="loan" required maxLength={44} autoComplete="off" spellCheck={false} placeholder="Enter a Solana loan address" />
          <button className="rf-button rf-accent" type="submit">Look up loan <ArrowUpRight size={16} aria-hidden="true" /></button>
        </form>
      </section>
      <section className="rf-panel rf-process" aria-labelledby="rf-loan-steps">
        <h2 id="rf-loan-steps">How a Ravfina loan works</h2>
        <ol>
          <li><FileSignature aria-hidden="true" /><div><h3>Agree on the terms</h3><p>Set the amount to repay and the due date.</p></div></li>
          <li><Wallet aria-hidden="true" /><div><h3>Fund the loan</h3><p>Both parties sign. The lender sends SOL to the borrower.</p></div></li>
          <li><CircleCheck aria-hidden="true" /><div><h3>Repay the lender</h3><p>Each payment reduces the balance in the loan record.</p></div></li>
        </ol>
      </section>
    </div>
  </Site>
}
