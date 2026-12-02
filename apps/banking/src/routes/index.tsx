import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, CircleCheck, FileCode, FileSignature, ShieldCheck, Wallet } from 'lucide-react'
import { Site, siteStyle } from '../site'
import landingStyles from '../landing.css?url'

export const Route = createFileRoute('/')({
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
      <p>Check your loans and wallet on Solana Devnet.</p>
    </section>

    <div className="rf-surface rf-network-banner">
      <span className="rf-feature-icon"><ShieldCheck size={20} aria-hidden="true" /></span>
      <div><strong>Devnet workspace</strong><p>Use test SOL only. No mainnet funds are involved.</p></div>
      <Link className="rf-button" to="/solana">Open wallet <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </div>

    <div className="rf-overview-panels">
      <section className="rf-panel rf-loan-panel" aria-labelledby="rf-find-loan">
        <div className="rf-panel-title"><span className="rf-feature-icon"><FileSignature size={19} aria-hidden="true" /></span><div>
          <h2 id="rf-find-loan">Find a loan</h2>
          <p>Read the terms, due date, and remaining balance directly from Devnet.</p>
        </div></div>
        <form className="rf-form" method="get" action="/lending">
          <label htmlFor="home-loan">Loan address</label>
          <input id="home-loan" name="loan" required maxLength={44} autoComplete="off" spellCheck={false} placeholder="Paste a loan address" aria-describedby="home-loan-note" />
          <button className="rf-button rf-accent" type="submit">Look up loan <ArrowRight size={16} aria-hidden="true" /></button>
          <p id="home-loan-note">No wallet connection needed.</p>
        </form>
      </section>
      <section className="rf-surface rf-directory" aria-labelledby="rf-directory-title">
        <h2 id="rf-directory-title">Workspace tools</h2>
        <Link className="rf-directory-row" to="/solana">
          <span className="rf-feature-icon"><Wallet size={19} aria-hidden="true" /></span>
          <span><strong>Solana wallet</strong><small>Balances, activity, and test SOL transfers</small></span><ArrowRight size={16} aria-hidden="true" />
        </Link>
        <Link className="rf-directory-row" to="/developers">
          <span className="rf-feature-icon"><FileCode size={19} aria-hidden="true" /></span>
          <span><strong>Lending program</strong><small>Program address and source code</small></span><ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </div>

    <section className="rf-process" aria-labelledby="rf-loan-steps">
      <h2 id="rf-loan-steps">How a Ravfina loan works</h2>
      <ol className="rf-surface">
        <li><span className="rf-step-icon"><FileSignature size={17} aria-hidden="true" /></span><div><h3>Agree on the terms</h3><p>Set the amount to repay and the due date.</p></div></li>
        <li><span className="rf-step-icon"><Wallet size={17} aria-hidden="true" /></span><div><h3>Fund the loan</h3><p>Both parties sign. SOL goes directly to the borrower.</p></div></li>
        <li><span className="rf-step-icon"><CircleCheck size={17} aria-hidden="true" /></span><div><h3>Repay the lender</h3><p>Each payment reduces the balance in the loan record.</p></div></li>
      </ol>
    </section>
  </Site>
}
