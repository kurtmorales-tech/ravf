import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowRight, ArrowUpRight, CircleCheck, FileCode, FileSignature, Wallet } from 'lucide-react'
import { Site, siteStyle } from '../site'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'Ravfia · Lending on Solana' },
      { name: 'description', content: 'Inspect on-chain loans and manage your wallet on Solana Devnet.' },
    ],
    links: [siteStyle],
  }),
  component: Home,
})

function Home() {
  return <Site>
    <section className="rf-hero">
      <div className="rf-wrap rf-hero-grid">
        <div className="rf-enter">
          <h1>Clear terms.<br />On-chain records.</h1>
          <p>Follow fixed-term SOL loans from funding through repayment. View the outstanding balance directly on Solana Devnet.</p>
          <div className="rf-actions">
            <Link className="rf-button rf-dark" to="/lending">Look up a loan <ArrowRight size={17} /></Link>
            <Link className="rf-button" to="/solana">Open wallet <ArrowUpRight size={17} /></Link>
          </div>
        </div>
        <div className="rf-process rf-enter" aria-label="Loan lifecycle">
          <p>Loan lifecycle</p>
          <ol>
            <li><FileSignature aria-hidden="true" /><span>Agree to fixed terms</span></li>
            <li><Wallet aria-hidden="true" /><span>Fund in native SOL</span></li>
            <li><CircleCheck aria-hidden="true" /><span>Repay the outstanding balance</span></li>
          </ol>
        </div>
      </div>
    </section>
    <section className="rf-wrap rf-products" aria-labelledby="rf-product-heading">
      <h2 id="rf-product-heading">Start with the tools you need.</h2>
      <div className="rf-product-grid">
        <Link to="/lending"><FileSignature aria-hidden="true" /><h3>Loan lookup</h3><p>Read the original terms, maturity date and outstanding balance by loan address.</p><ArrowUpRight size={20} /></Link>
        <Link to="/solana"><Wallet aria-hidden="true" /><h3>Solana wallet</h3><p>Connect your wallet to see its Devnet balance, recent activity and transfer options.</p><ArrowUpRight size={20} /></Link>
        <Link to="/developers"><FileCode aria-hidden="true" /><h3>Developers</h3><p>Find the program address, source code and instructions for working with Ravfia.</p><ArrowUpRight size={20} /></Link>
      </div>
    </section>
  </Site>
}
