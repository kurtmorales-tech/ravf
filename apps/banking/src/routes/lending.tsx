import { createFileRoute, useRouter } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { Effect } from 'effect'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { address, getTransactionEncoder, isAddress } from '@solana/kit'
import {
  bankingRuntime, chain, explorerUrl, formatSol, prepareFund, prepareRepay, readLoan, reconcileTransfer,
  sendAndReconcile, transferStatusText, verifySignedFundTransaction, verifySignedTransaction,
} from '../banking/solana'
import type { PreparedFund, PreparedRepay } from '../banking/solana'
import { compatibleAccounts, discoverWallets } from '../banking/wallet.ts'
import type { Wallet, WalletAccount } from '../banking/wallet.ts'
import { Site, siteStyle } from '../site'

export const Route = createFileRoute('/lending')({
  head: () => ({ meta: [{ title: 'Loan lookup · Ravfina' }], links: [siteStyle] }),
  validateSearch: (search): { loan?: string } => typeof search.loan === 'string' ? { loan: search.loan.trim() } : {},
  // Keep the empty lookup page server-rendered, but use the browser's Devnet RPC path for account reads.
  ssr: ({ search }) => !(search.status === 'success' && search.value.loan !== undefined),
  loaderDeps: ({ search }) => ({ loan: search.loan }),
  loader: async ({ deps: { loan }, abortController }) => {
    if (loan === undefined) return null
    if (!isAddress(loan)) return { notice: 'Enter a valid Solana address for the loan.' }
    return bankingRuntime.runPromise(
      readLoan(address(loan)).pipe(
        Effect.map(record => record ? {
          principal: formatSol(record.principal),
          totalDue: formatSol(record.totalDue),
          outstanding: formatSol(record.outstanding),
          outstandingLamports: record.outstanding.toString(),
          borrower: record.borrower,
          dueAt: formatDueDate(record.dueAt),
          paid: record.outstanding === 0n,
        } : { notice: 'No Ravfina loan was found at that address on Devnet.' }),
        Effect.catch(error => Effect.succeed({ notice: error.message })),
      ),
      { signal: abortController.signal },
    )
  },
  component: Lending,
})

function formatDueDate(seconds: bigint) {
  const date = new Date(Number(seconds) * 1000)
  return Number.isNaN(date.getTime()) ? `${seconds} seconds since Unix epoch` : date.toISOString().split('T')[0]
}

function Lending() {
  const { loan } = Route.useSearch()
  const result = Route.useLoaderData()
  return <Site>
    <section className="rf-page">
      <div className="rf-wrap">
        <h1>Look up a loan</h1>
        <p>See how much is still owed and when it’s due on a Ravfina loan on Solana Devnet.</p>
      </div>
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-lookup">
      <h2 id="rf-lookup">Find a Ravfina loan</h2>
      <form key={loan ?? ''} className="rf-panel rf-form" method="get" action="/lending">
        <label htmlFor="loan-address">Loan address</label>
        <input id="loan-address" name="loan" defaultValue={loan} required maxLength={44} autoComplete="off" spellCheck={false} aria-describedby="rf-loan-help" />
        <button className="rf-button rf-accent" type="submit">Look up loan <ArrowRight size={17} /></button>
        <p id="rf-loan-help">Enter the address of the loan itself. You can look it up without connecting a wallet.</p>
      </form>
      {result && ('notice' in result
        ? <p className="rf-result" role="status">{result.notice}</p>
        : <><dl className="rf-panel rf-result rf-record">
          <div><dt>Remaining balance</dt><dd>{result.outstanding} SOL</dd></div>
          <div><dt>Amount borrowed</dt><dd>{result.principal} SOL</dd></div>
          <div><dt>Original amount to repay</dt><dd>{result.totalDue} SOL</dd></div>
          <div><dt>Due date (UTC)</dt><dd>{result.dueAt}</dd></div>
          <div><dt>Status</dt><dd>{result.paid ? 'Paid in full' : 'Balance due'}</dd></div>
        </dl>
        {!result.paid && loan && isAddress(loan) && <RepayPanel
          key={loan}
          loanAddress={loan}
          borrower={result.borrower}
          outstandingLamports={result.outstandingLamports}
        />}</>)}
    </section>
    <section className="rf-wrap rf-content" aria-labelledby="rf-fund">
      <h2 id="rf-fund">Fund a new loan</h2>
      <p>Fund a Ravfina loan on Solana Devnet. The lender and the borrower both sign the same transaction in this browser session.</p>
      <FundPanel />
    </section>
  </Site>
}

function RepayPanel({ loanAddress, borrower, outstandingLamports }: {
  loanAddress: string
  borrower: string
  outstandingLamports: string
}) {
  const router = useRouter()
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [walletChoice, setWalletChoice] = useState<Wallet>()
  const [wallet, setWallet] = useState<Wallet>()
  const [accounts, setAccounts] = useState<WalletAccount[]>([])
  const [selected, setSelected] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const [amount, setAmount] = useState('')
  const [remaining, setRemaining] = useState(outstandingLamports)
  const [review, setReview] = useState<PreparedRepay>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [receipt, setReceipt] = useState<import('../banking/solana.ts').TransferReceipt>()
  const locked = useRef(false)

  useEffect(() => discoverWallets(setWallets), [])

  // Follow account switches in the connected wallet, like the dashboard does.
  useEffect(() => {
    if (!wallet) return
    return wallet.features['standard:events'].on('change', change => {
      const available = compatibleAccounts(change.accounts ?? [])
      setAccounts(available)
      setSelected(previous => available.some(entry => entry.address === previous) ? previous : '')
    })
  }, [wallet])

  const payer = selected || ''
  const isBorrower = payer !== '' && payer === borrower
  const walletChoiceIndex = walletChoice ? wallets.indexOf(walletChoice) : -1

  function disconnect() {
    setWallet(undefined)
    setAccounts([])
    setSelected('')
    setWalletChoice(undefined)
    setReview(undefined)
    setError('')
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (connecting) return
    const next = wallets[walletChoiceIndex]
    if (!next) return
    setConnecting(true)
    setConnectionError('')
    try {
      const result = await next.features['standard:connect'].connect()
      const available = compatibleAccounts(result.accounts)
      if (available.length === 0) {
        setConnectionError('Switch your wallet to a Solana Devnet account, then try again.')
        return
      }
      setAccounts(available)
      setSelected(available[0].address)
      setWallet(next)
    } catch {
      setConnectionError('Could not connect. Unlock your wallet and approve the connection to try again.')
    } finally {
      setConnecting(false)
    }
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!isBorrower || locked.current || receipt) return
    locked.current = true
    setBusy('Checking repayment…')
    setError('')
    try {
      const result = await bankingRuntime.runPromise(Effect.result(
        prepareRepay({ amount: amount.trim() }, address(loanAddress), address(payer)),
      ))
      if (result._tag === 'Success') setReview(result.success)
      else setError(result.failure.message)
    } catch {
      setError('Repayment review is temporarily unavailable.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function approve() {
    if (!wallet || !review || !isBorrower || locked.current || receipt) return
    const account = accounts.find(entry => entry.address === payer)
    if (!account) {
      setError('The connected wallet account changed. Reconnect and review the repayment again.')
      return
    }
    locked.current = true
    setBusy('Waiting for wallet…')
    setError('')
    let signedBytes: Uint8Array | undefined
    try {
      const [result] = await wallet.features['solana:signTransaction'].signTransaction({
        account,
        chain,
        transaction: Uint8Array.from(getTransactionEncoder().encode(review.transaction)),
      })
      signedBytes = result?.signedTransaction
      if (!signedBytes) setError('The wallet did not return a signed transaction.')
    } catch {
      setError('The wallet did not approve the repayment.')
    }

    try {
      if (!signedBytes) return
      const signed = await bankingRuntime.runPromise(Effect.result(
        verifySignedTransaction(review.transaction, signedBytes, address(payer)),
      ))
      if (signed._tag === 'Failure') {
        setError(signed.failure.message)
        return
      }
      const { signature, wire } = signed.success
      setReceipt({ signature, status: 'checking' })
      setReview(undefined)
      setBusy('Confirming…')
      await updateReceipt(signature, await bankingRuntime.runPromise(sendAndReconcile({ signature, wire })))
    } catch {
      setReceipt(previous => previous?.status === 'checking' ? { ...previous, status: 'unknown' } : previous)
      setError('Could not complete the repayment flow.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function updateReceipt(signature: NonNullable<typeof receipt>['signature'], status: NonNullable<typeof receipt>['status']) {
    setReceipt({ signature, status })
    if (status === 'confirmed') {
      const fresh = await bankingRuntime.runPromise(Effect.result(readLoan(address(loanAddress))))
      if (fresh._tag === 'Success' && fresh.success) setRemaining(fresh.success.outstanding.toString())
    }
  }

  async function checkRepaymentStatus() {
    if (receipt?.status !== 'unknown' || locked.current) return
    locked.current = true
    setBusy('Checking status…')
    setError('')
    try {
      await updateReceipt(receipt.signature, await bankingRuntime.runPromise(reconcileTransfer(receipt.signature)))
    } catch {
      setError('Could not refresh the repayment details.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  return <section className="rf-panel rf-repay" aria-labelledby="rf-repay">
    <h2 id="rf-repay">Repay this loan</h2>
    <p>Repayments go to the lender on Solana Devnet. Only the borrower’s wallet can repay.</p>
    {wallet && <div className="rf-form">
      <label htmlFor="repay-account">Wallet account</label>
      <select id="repay-account" value={selected} onChange={event => setSelected(event.target.value)}>
        {accounts.map(entry => <option key={entry.address} value={entry.address}>{entry.address}</option>)}
      </select>
      <button className="rf-button" type="button" onClick={disconnect}>Disconnect</button>
    </div>}
    {!wallet && !receipt ? (
      <form className="rf-form" onSubmit={connect}>
        <label htmlFor="repay-wallet">Wallet</label>
        {wallets.length ? (
          <select id="repay-wallet" value={walletChoiceIndex} onChange={event => setWalletChoice(wallets[Number(event.target.value)])}>
            <option value={-1}>Choose a wallet</option>
            {wallets.map((entry, index) => <option key={entry.name} value={index}>{entry.name}</option>)}
          </select>
        ) : <p>No compatible wallet found. Install a Solana wallet that supports Devnet, then reload this page.</p>}
        <button className="rf-button rf-accent" type="submit" disabled={walletChoiceIndex < 0 || connecting}>
          {connecting ? 'Connecting…' : 'Connect wallet'}
        </button>
        {connectionError && <p role="alert">{connectionError}</p>}
      </form>
    ) : receipt ? (
      <div>
        <p role="status">{transferStatusText[receipt.status]}</p>
        <p>Last observed balance: {formatSol(BigInt(remaining))} SOL</p>
        <a href={explorerUrl(receipt.signature)} target="_blank" rel="noreferrer">View on Solana Explorer</a>
        {error && <p role="alert">{error}</p>}
        {receipt.status === 'unknown' ? (
          <button className="rf-button rf-accent" type="button" disabled={busy !== ''} onClick={() => void checkRepaymentStatus()}>{busy || 'Check status'}</button>
        ) : receipt.status !== 'checking' && (remaining === '0' ? (
          <p>This loan is now paid in full.</p>
        ) : (
          <button className="rf-button rf-accent" type="button" disabled={busy !== ''} onClick={() => { setReceipt(undefined); setAmount(''); setError('') }}>
            Make another repayment
          </button>
        ))}
        <button className="rf-button" type="button" onClick={() => void router.invalidate()}>
          Look up the loan again
        </button>
      </div>
    ) : !isBorrower ? (
      <p role="status">The connected wallet ({payer}) is not the borrower on this loan. Connect the borrower’s wallet to repay.</p>
    ) : review ? (
      <div>
        <dl className="rf-record">
          <div><dt>Repayment</dt><dd>{formatSol(review.amount)} SOL</dd></div>
          <div><dt>Network fee</dt><dd>{formatSol(review.fee)} SOL</dd></div>
          <div><dt>Remaining after payment</dt><dd>{formatSol(review.expectedRemaining - review.amount)} SOL</dd></div>
        </dl>
        <button className="rf-button rf-accent" type="button" onClick={approve} disabled={busy !== ''}>
          {busy || 'Approve repayment'}
        </button>
        <button className="rf-button" type="button" onClick={() => setReview(undefined)} disabled={busy !== ''}>Back</button>
        {error && <p role="alert">{error}</p>}
      </div>
    ) : (
      <form className="rf-form" onSubmit={prepare}>
        <label htmlFor="repay-amount">Amount (SOL)</label>
        <input id="repay-amount" value={amount} onChange={event => setAmount(event.target.value)}
          required inputMode="decimal" autoComplete="off" spellCheck={false}
          aria-describedby="rf-repay-help" placeholder={`Up to ${formatSol(BigInt(remaining))}`} />
        <button className="rf-button rf-accent" type="submit" disabled={busy !== ''}>{busy || 'Review repayment'}</button>
        <p id="rf-repay-help">Enter an amount up to the remaining balance of {formatSol(BigInt(remaining))} SOL.</p>
        {error && <p role="alert">{error}</p>}
      </form>
    )}
  </section>
}

type WalletSelection = { wallet: Wallet; account: WalletAccount }

// One wallet connection block. The fund flow uses two: one for the lender,
// one for the borrower, so each side signs the same transaction.
function WalletConnect({ label, idPrefix, onAccount }: {
  label: string
  idPrefix: string
  onAccount: (selection: WalletSelection | undefined) => void
}) {
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [walletChoice, setWalletChoice] = useState<Wallet>()
  const [wallet, setWallet] = useState<Wallet>()
  const [accounts, setAccounts] = useState<WalletAccount[]>([])
  const [selected, setSelected] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const report = useRef(onAccount)
  report.current = onAccount

  useEffect(() => discoverWallets(setWallets), [])

  // Follow account switches in the connected wallet, like the dashboard does.
  useEffect(() => {
    if (!wallet) return
    return wallet.features['standard:events'].on('change', change => {
      const available = compatibleAccounts(change.accounts ?? [])
      setAccounts(available)
      setSelected(previous => available.some(entry => entry.address === previous) ? previous : '')
    })
  }, [wallet])

  useEffect(() => {
    const account = accounts.find(entry => entry.address === selected)
    report.current(wallet && account ? { wallet, account } : undefined)
  }, [wallet, accounts, selected])

  const walletChoiceIndex = walletChoice ? wallets.indexOf(walletChoice) : -1

  function disconnect() {
    setWallet(undefined)
    setAccounts([])
    setSelected('')
    setWalletChoice(undefined)
    setConnectionError('')
  }

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (connecting) return
    const next = wallets[walletChoiceIndex]
    if (!next) return
    setConnecting(true)
    setConnectionError('')
    try {
      const result = await next.features['standard:connect'].connect()
      const available = compatibleAccounts(result.accounts)
      if (available.length === 0) {
        setConnectionError('Switch your wallet to a Solana Devnet account, then try again.')
        return
      }
      setAccounts(available)
      setSelected(available[0].address)
      setWallet(next)
    } catch {
      setConnectionError('Could not connect. Unlock your wallet and approve the connection to try again.')
    } finally {
      setConnecting(false)
    }
  }

  if (wallet) {
    return <div className="rf-form">
      <label htmlFor={`${idPrefix}-account`}>{label} account</label>
      <select id={`${idPrefix}-account`} value={selected} onChange={event => setSelected(event.target.value)}>
        {accounts.map(entry => <option key={entry.address} value={entry.address}>{entry.address}</option>)}
      </select>
      <button className="rf-button" type="button" onClick={disconnect}>Disconnect</button>
    </div>
  }

  return <form className="rf-form" onSubmit={connect}>
    <label htmlFor={`${idPrefix}-wallet`}>{label} wallet</label>
    {wallets.length ? (
      <select id={`${idPrefix}-wallet`} value={walletChoiceIndex} onChange={event => setWalletChoice(wallets[Number(event.target.value)])}>
        <option value={-1}>Choose a wallet</option>
        {wallets.map((entry, index) => <option key={entry.name} value={index}>{entry.name}</option>)}
      </select>
    ) : <p>No compatible wallet found. Install a Solana wallet that supports Devnet, then reload this page.</p>}
    <button className="rf-button rf-accent" type="submit" disabled={walletChoiceIndex < 0 || connecting}>
      {connecting ? 'Connecting…' : `Connect ${label.toLowerCase()} wallet`}
    </button>
    {connectionError && <p role="alert">{connectionError}</p>}
  </form>
}

function tomorrowDate() {
  const date = new Date(Date.now() + 86_400_000)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function parseSolAmount(value: string) {
  const match = /^(?:0|[1-9]\d{0,9})(?:\.(\d{1,9}))?$/.exec(value.trim())
  if (!match) return null
  const [whole, fraction = ''] = value.trim().split('.')
  return BigInt(whole) * 1_000_000_000n + BigInt(fraction.padEnd(9, '0'))
}

function FundPanel() {
  const [lender, setLender] = useState<WalletSelection>()
  const [borrower, setBorrower] = useState<WalletSelection>()
  const [principal, setPrincipal] = useState('')
  const [totalDue, setTotalDue] = useState('')
  const [dueDate, setDueDate] = useState(tomorrowDate)
  const [loanId, setLoanId] = useState(() => String(Date.now()))
  const [review, setReview] = useState<PreparedFund>()
  const [lenderSigned, setLenderSigned] = useState<Uint8Array>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [receipt, setReceipt] = useState<import('../banking/solana.ts').TransferReceipt & {
    loan: string
    principal: string
    totalDue: string
  }>()
  const locked = useRef(false)
  const reviewRef = useRef<HTMLDivElement>(null)
  const receiptRef = useRef<HTMLDivElement>(null)

  const sameWallet = lender !== undefined && borrower !== undefined &&
    lender.account.address === borrower.account.address
  const lenderAddress = lender?.account.address
  const borrowerAddress = borrower?.account.address

  // A review is built for one lender/borrower pair. If either side switches
  // account or disconnects, drop it instead of signing a stale transaction.
  useEffect(() => {
    setReview(undefined)
    setLenderSigned(undefined)
  }, [lenderAddress, borrowerAddress])

  // Move focus to the new step when the panel changes state.
  useEffect(() => {
    if (review) reviewRef.current?.focus()
  }, [review])
  const receiptSignature = receipt?.signature
  useEffect(() => {
    if (receiptSignature) receiptRef.current?.focus()
  }, [receiptSignature])

  const principalLamports = parseSolAmount(principal)
  const totalDueLamports = parseSolAmount(totalDue)
  const totalsInvalid = principalLamports !== null && totalDueLamports !== null &&
    totalDueLamports < principalLamports

  function reset() {
    setReview(undefined)
    setLenderSigned(undefined)
    setReceipt(undefined)
    setError('')
    setPrincipal('')
    setTotalDue('')
    setDueDate(tomorrowDate())
    setLoanId(String(Date.now()))
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!lender || !borrower || sameWallet || locked.current || receipt) return
    locked.current = true
    setBusy('Checking funding…')
    setError('')
    try {
      const result = await bankingRuntime.runPromise(Effect.result(
        prepareFund({
          borrower: borrower.account.address,
          principal: principal.trim(),
          totalDue: totalDue.trim(),
          dueAt: dueDate,
          loanId,
        }, address(lender.account.address)),
      ))
      if (result._tag === 'Success') setReview(result.success)
      else setError(result.failure.message)
    } catch {
      setError('Funding review is temporarily unavailable.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function signLender() {
    if (!lender || !review || locked.current) return
    locked.current = true
    setBusy('Waiting for the lender wallet…')
    setError('')
    try {
      const [result] = await lender.wallet.features['solana:signTransaction'].signTransaction({
        account: lender.account,
        chain,
        transaction: Uint8Array.from(getTransactionEncoder().encode(review.transaction)),
      })
      const signedBytes = result?.signedTransaction
      if (!signedBytes) setError('The lender wallet did not return a signed transaction.')
      else setLenderSigned(signedBytes)
    } catch {
      setError('The lender wallet did not approve the funding.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function signBorrowerAndSend() {
    if (!borrower || !lender || !review || !lenderSigned || locked.current || receipt) return
    locked.current = true
    setBusy('Waiting for the borrower wallet…')
    setError('')
    let signedBytes: Uint8Array | undefined
    try {
      const [result] = await borrower.wallet.features['solana:signTransaction'].signTransaction({
        account: borrower.account,
        chain,
        transaction: lenderSigned,
      })
      signedBytes = result?.signedTransaction
      if (!signedBytes) setError('The borrower wallet did not return a signed transaction.')
    } catch {
      setError('The borrower wallet did not approve the funding.')
    }

    try {
      if (!signedBytes) return
      const signed = await bankingRuntime.runPromise(Effect.result(
        verifySignedFundTransaction(
          review.transaction, signedBytes,
          address(lender.account.address), address(borrower.account.address),
        ),
      ))
      if (signed._tag === 'Failure') {
        setError(signed.failure.message)
        return
      }
      const { signature, wire } = signed.success
      setReceipt({
        signature,
        status: 'checking',
        loan: review.loan,
        principal: formatSol(review.principal),
        totalDue: formatSol(review.totalDue),
      })
      setReview(undefined)
      setLenderSigned(undefined)
      setBusy('Confirming…')
      const status = await bankingRuntime.runPromise(sendAndReconcile({ signature, wire }))
      setReceipt(previous => previous && { ...previous, status })
    } catch {
      setReceipt(previous => previous?.status === 'checking' ? { ...previous, status: 'unknown' } : previous)
      setError('Could not complete the funding flow.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function checkFundingStatus() {
    if (receipt?.status !== 'unknown' || locked.current) return
    locked.current = true
    setBusy('Checking status…')
    setError('')
    try {
      const status = await bankingRuntime.runPromise(reconcileTransfer(receipt.signature))
      setReceipt(previous => previous && { ...previous, status })
    } catch {
      setError('Could not check the funding status.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  return <section className="rf-panel rf-fund">
    <p>The lender sends the principal to the borrower and the loan is created on Devnet. Both wallets sign the same transaction.</p>
    <WalletConnect label="Lender" idPrefix="fund-lender" onAccount={setLender} />
    <WalletConnect label="Borrower" idPrefix="fund-borrower" onAccount={setBorrower} />
    {sameWallet && <p role="alert">The borrower must be a different wallet account from the lender.</p>}
    {receipt ? (
      <div ref={receiptRef} tabIndex={-1}>
        <p role="status">{transferStatusText[receipt.status]}</p>
        <dl className="rf-record">
          <div><dt>{receipt.status === 'confirmed' ? 'Principal funded' : 'Requested principal'}</dt><dd>{receipt.principal} SOL</dd></div>
          <div><dt>{receipt.status === 'confirmed' ? 'Total to repay' : 'Requested total'}</dt><dd>{receipt.totalDue} SOL</dd></div>
          <div><dt>Loan</dt><dd>{receipt.loan}</dd></div>
        </dl>
        <a href={explorerUrl(receipt.signature)} target="_blank" rel="noreferrer">View on Solana Explorer</a>
        {error && <p role="alert">{error}</p>}
        <div className="rf-actions">
          {receipt.status === 'unknown' ? (
            <button className="rf-button rf-accent" type="button" disabled={busy !== ''} onClick={() => void checkFundingStatus()}>{busy || 'Check status'}</button>
          ) : receipt.status !== 'checking' && (
            <button className="rf-button rf-accent" type="button" onClick={reset} disabled={busy !== ''}>Fund another loan</button>
          )}
        </div>
      </div>
    ) : review ? (
      <div ref={reviewRef} tabIndex={-1}>
        <dl className="rf-record">
          <div><dt>Lender</dt><dd>{review.lender}</dd></div>
          <div><dt>Borrower</dt><dd>{review.borrower}</dd></div>
          <div><dt>Principal to borrower</dt><dd>{formatSol(review.principal)} SOL</dd></div>
          <div><dt>Total to repay</dt><dd>{formatSol(review.totalDue)} SOL</dd></div>
          <div><dt>Due date (UTC)</dt><dd>{formatDueDate(review.dueAt)}</dd></div>
          <div><dt>Network fee</dt><dd>{formatSol(review.fee)} SOL</dd></div>
          <div><dt>Market</dt><dd>{review.market}</dd></div>
          <div><dt>Loan</dt><dd>{review.loan}</dd></div>
          <div><dt>Loan number</dt><dd>{review.loanId.toString()}</dd></div>
        </dl>
        {!lenderSigned ? (
          <div>
            <p>The lender signs first. The borrower then signs the same transaction.</p>
            <div className="rf-actions">
              <button className="rf-button rf-accent" type="button" onClick={signLender} disabled={!lender || !borrower || sameWallet || busy !== ''}>
                {busy || 'Lender: sign funding'}
              </button>
              <button className="rf-button" type="button" onClick={() => setReview(undefined)} disabled={busy !== ''}>Back</button>
            </div>
          </div>
        ) : (
          <div>
            <p>The lender has signed. The borrower now signs the same transaction to fund the loan.</p>
            <div className="rf-actions">
              <button className="rf-button rf-accent" type="button" onClick={signBorrowerAndSend} disabled={!lender || !borrower || sameWallet || busy !== ''}>
                {busy || 'Borrower: sign and send'}
              </button>
              <button className="rf-button" type="button" onClick={() => { setLenderSigned(undefined); setReview(undefined) }} disabled={busy !== ''}>Edit details</button>
            </div>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
    ) : (
      <form className="rf-form" onSubmit={prepare}>
        <label htmlFor="fund-principal">Principal (SOL)</label>
        <input id="fund-principal" value={principal} onChange={event => setPrincipal(event.target.value)}
          required inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0.05" />
        <label htmlFor="fund-total-due">Total to repay (SOL)</label>
        <input id="fund-total-due" value={totalDue} onChange={event => setTotalDue(event.target.value)}
          required inputMode="decimal" autoComplete="off" spellCheck={false} placeholder="0.055"
          aria-describedby="rf-fund-interest-help" />
        <p id="rf-fund-interest-help">Enter the total the borrower repays. The site does not compute interest.</p>
        <label htmlFor="fund-due-date">Due date (UTC)</label>
        <input id="fund-due-date" type="date" value={dueDate} min={tomorrowDate()}
          onChange={event => setDueDate(event.target.value)} required />
        <label htmlFor="fund-loan-id">Loan number</label>
        <input id="fund-loan-id" value={loanId} readOnly aria-describedby="rf-loan-id-help" />
        <button className="rf-button" type="button" onClick={() => setLoanId(String(Date.now()))}>New number</button>
        <p id="rf-loan-id-help">Generated from the current time. If a loan already uses this number, generate a new one.</p>
        {totalsInvalid && <p role="alert">Total to repay must be at least the principal.</p>}
        <button className="rf-button rf-accent" type="submit" disabled={!lender || !borrower || sameWallet || totalsInvalid || busy !== ''}>
          {busy || 'Review funding'}
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    )}
  </section>
}
