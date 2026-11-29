import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { Site, siteStyle } from '../site'
import { programAddress } from '../banking/solana'

export const Route = createFileRoute('/developers')({
  head: () => ({ meta: [{ title: 'Developers · Ravfia' }], links: [siteStyle] }),
  component: Developers,
})

function Developers() {
  return <Site>
    <section className="rf-page">
      <div className="rf-wrap">
        <h1>Build with Ravfia.</h1>
        <p>The Anchor program manages authority-owned markets and fixed-term native SOL loans.</p>
      </div>
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-program">
      <h2 id="rf-program">Devnet program</h2>
      <div className="rf-panel">
        <p>Program address</p>
        <code>{programAddress}</code>
        <div className="rf-actions">
          <a className="rf-button rf-accent" href="https://github.com/kurtmorales-tech/ravf/tree/main/programs/ravf-lending">Read program source <ArrowUpRight size={16} /></a>
          <a className="rf-button" href={`https://explorer.solana.com/address/${programAddress}?cluster=devnet`}>View on Solana Explorer <ArrowUpRight size={16} /></a>
        </div>
      </div>
      <div className="rf-notes">
        <h3>Funding</h3><p>The lender and borrower sign the funding instruction. SOL goes directly to the borrower.</p>
        <h3>Repayment</h3><p>The borrower supplies their last observed outstanding balance with each payment. The program rejects stale balances and sends repayments to the recorded lender.</p>
        <Link to="/lending">Look up a loan address</Link>
      </div>
    </section>
  </Site>
}
