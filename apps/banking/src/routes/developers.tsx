import { createFileRoute, Link } from '@tanstack/react-router'
import { ArrowUpRight } from 'lucide-react'
import { Site, siteStyle } from '../site'
import { programAddress } from '../banking/solana'

export const Route = createFileRoute('/developers')({
  head: () => ({ meta: [{ title: 'Developers · Ravfina' }], links: [siteStyle] }),
  component: Developers,
})

function Developers() {
  return <Site>
    <section className="rf-page">
      <div className="rf-wrap">
        <h1>Lending program</h1>
        <p>Ravfina’s Anchor program funds and tracks fixed-term SOL loans on Solana Devnet.</p>
      </div>
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-program">
      <h2 id="rf-program">Devnet program</h2>
      <div className="rf-panel rf-program-panel">
        <p>Program address</p>
        <code>{programAddress}</code>
        <div className="rf-actions">
          <a className="rf-button rf-accent" href="https://github.com/kurtmorales-tech/ravf/tree/main/programs/ravf-lending">View source on GitHub <ArrowUpRight size={16} /></a>
          <a className="rf-button" href={`https://explorer.solana.com/address/${programAddress}?cluster=devnet`}>View on Solana Explorer <ArrowUpRight size={16} /></a>
        </div>
      </div>
      <div className="rf-panel rf-notes">
        <div><h3>Funding</h3><p>The lender and borrower both sign the transaction. It sends SOL from the lender directly to the borrower.</p></div>
        <div><h3>Repayment</h3><p>Each repayment includes the balance the borrower expects to owe. If that balance still matches the loan record, the program sends the payment to the lender. Otherwise, the borrower must check the balance and try again.</p></div>
        <Link to="/lending">Go to loan lookup</Link>
      </div>
    </section>
  </Site>
}
