import { createFileRoute, Link } from '@tanstack/react-router'
import { isSignature } from '@solana/kit'
import { ArrowUpRight } from 'lucide-react'
import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Site, siteStyle } from '../site'
import { bankingRuntime, explorerUrl, lookupTransferStatus, programAddress } from '../banking/solana'
import type { Signature } from '@solana/kit'

const statusText = {
  checking: 'Checking Devnet for confirmation…',
  confirmed: 'Confirmed on Devnet.',
  failed: 'Devnet recorded the transaction as failed.',
  unknown: 'Transaction outcome unknown. A missing result does not mean it was never sent.',
} as const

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
      <div className="rf-panel">
        <p>Program address</p>
        <code>{programAddress}</code>
        <div className="rf-actions">
          <a className="rf-button rf-accent" href="https://github.com/kurtmorales-tech/ravf/tree/main/programs/ravf-lending">View source on GitHub <ArrowUpRight size={16} /></a>
          <a className="rf-button" href={`https://explorer.solana.com/address/${programAddress}?cluster=devnet`}>View on Solana Explorer <ArrowUpRight size={16} /></a>
        </div>
      </div>
      <div className="rf-panel rf-notes">
        <h3>Funding</h3><p>The lender and borrower both sign the transaction. It sends SOL from the lender directly to the borrower.</p>
        <h3>Repayment</h3><p>Each repayment includes the balance the borrower expects to owe. If that balance still matches the loan record, the program sends the payment to the lender. Otherwise, the borrower must check the balance and try again.</p>
        <Link to="/lending">Go to loan lookup</Link>
      </div>
      <TransactionLookup />
    </section>
  </Site>
}

function TransactionLookup() {
  const [input, setInput] = useState('')
  const [receipt, setReceipt] = useState<{ signature: Signature; status: keyof typeof statusText }>()
  const [invalid, setInvalid] = useState(false)
  const locked = useRef(false)

  async function lookup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current) return
    const signature = input.trim()
    try {
      if (!isSignature(signature)) throw new Error('Invalid signature')
      setInvalid(false)
    } catch {
      setInvalid(true)
      setReceipt(undefined)
      return
    }
    locked.current = true
    setReceipt({ signature, status: 'checking' })
    try {
      const status = await bankingRuntime.runPromise(lookupTransferStatus(signature))
      setReceipt({ signature, status })
    } catch {
      setReceipt({ signature, status: 'unknown' })
    } finally {
      locked.current = false
    }
  }

  return <section className="rf-panel rf-notes" aria-labelledby="rf-transaction-lookup">
    <h3 id="rf-transaction-lookup">Check a Devnet transaction</h3>
    <p id="rf-signature-help">Paste the original transaction signature. This lookup cannot send or sign anything.</p>
    <form className="rf-form" onSubmit={event => void lookup(event)}>
      <label htmlFor="rf-signature">Transaction signature</label>
      <input id="rf-signature" value={input} onChange={event => { setInput(event.target.value); setInvalid(false); setReceipt(undefined) }}
        required maxLength={88} autoComplete="off" spellCheck={false} disabled={receipt?.status === 'checking'}
        aria-invalid={invalid || undefined} aria-describedby={invalid ? 'rf-signature-help rf-signature-error' : 'rf-signature-help'} />
      <button className="rf-button" type="submit" disabled={receipt?.status === 'checking'}>Check status</button>
      {invalid && <p id="rf-signature-error" role="alert">Enter a valid Solana transaction signature.</p>}
    </form>
    <p role="status">{receipt ? statusText[receipt.status] : ''}</p>
    {receipt && <a href={explorerUrl(receipt.signature)}>View original transaction in Solana Explorer</a>}
  </section>
}
