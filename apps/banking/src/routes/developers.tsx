import { createFileRoute, Link } from '@tanstack/react-router'
import { Button } from '@once-ui-system/core/components/Button'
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
        <h1>Build with Ravfia</h1>
        <p>Find the Rust program that records fixed-term SOL loans and repayments.</p>
      </div>
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-program">
      <h2 id="rf-program">Devnet program</h2>
      <div className="rf-panel">
        <p>Program address</p>
        <code>{programAddress}</code>
        <div className="rf-actions">
          <Button className="rf-button rf-accent" href="https://github.com/kurtmorales-tech/ravf/tree/main/programs/ravf-lending" weight="default"><span>Read source on GitHub</span><ArrowUpRight size={16} aria-hidden="true" /></Button>
          <Button className="rf-button" href={`https://explorer.solana.com/address/${programAddress}?cluster=devnet`} weight="default" variant="secondary"><span>View on Solana Explorer</span><ArrowUpRight size={16} aria-hidden="true" /></Button>
        </div>
      </div>
      <div className="rf-notes">
        <h3>Funding</h3><p>The lender and borrower both sign. The lender’s SOL goes directly to the borrower.</p>
        <h3>Repayment</h3><p>The borrower sends SOL back to the lender. If the amount owed changed since the borrower last checked it, the program rejects the payment so the borrower can review the new balance.</p>
        <Link to="/lending">Look up a loan address</Link>
      </div>
    </section>
  </Site>
}
