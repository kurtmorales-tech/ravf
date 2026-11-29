import { address, getTransactionEncoder, isAddress } from '@solana/kit'
import { Effect } from 'effect'
import { Activity as ActivityIcon, ArrowDownUp, ArrowUpRight, Eye, EyeOff, Layers, LayoutDashboard, Menu, RefreshCw, Wallet as WalletIcon, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import {
  bankingRuntime, broadcastTransfer, chain, explorerUrl, formatSol, prepareTransfer,
  readAccount, verifySignedTransaction, watchTransfer,
} from './solana.ts'
import type { AccountSnapshot, PreparedTransfer } from './solana.ts'
import { compatibleAccounts, discoverWallets } from './wallet.ts'
import type { Wallet, WalletAccount } from './wallet.ts'

type Connection = { wallet: Wallet; account: WalletAccount }

const nav = [
  { name: 'Overview', id: 'overview', Icon: LayoutDashboard },
  { name: 'Accounts', id: 'accounts', Icon: WalletIcon },
  { name: 'Activity', id: 'activity', Icon: ActivityIcon },
]

export function Dashboard() {
  const [section, setSection] = useState('overview')
  const [menuOpen, setMenuOpen] = useState(false)
  const [showBalance, setShowBalance] = useState(true)
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [wallet, setWallet] = useState<Wallet>()
  const [accounts, setAccounts] = useState<readonly WalletAccount[]>([])
  const [selected, setSelected] = useState('')
  const [connecting, setConnecting] = useState(false)
  const [connectionError, setConnectionError] = useState('')
  const active = useRef<Connection | undefined>(undefined)
  const observedAccounts = useRef<readonly WalletAccount[]>([])
  const connectTarget = useRef<HTMLSelectElement>(null)
  const walletPanel = useRef<HTMLElement>(null)
  const transferDialog = useRef<HTMLDialogElement>(null)

  useEffect(() => discoverWallets(setWallets), [])
  useEffect(() => {
    if (!wallet) return
    return wallet.features['standard:events'].on('change', change => {
      if (!change.accounts) return
      const next = compatibleAccounts(change.accounts)
      observedAccounts.current = next
      active.current = undefined
      setAccounts(next)
    })
  }, [wallet])

  const account = accounts.find(item => item.address === selected) ?? accounts[0]
  const payer = account && isAddress(account.address) ? address(account.address) : undefined
  const connection = wallet && account && payer ? { wallet, account } : undefined

  useEffect(() => {
    active.current = connection
  }, [wallet, account, payer])

  async function connect(index: number) {
    const next = wallets[index]
    if (!next) return
    setConnecting(true)
    setConnectionError('')
    try {
      const result = await next.features['standard:connect'].connect()
      const available = compatibleAccounts(result.accounts)
      if (available.length === 0) {
        setConnectionError('Enable a devnet account in your wallet and reconnect.')
        return
      }
      observedAccounts.current = available
      setAccounts(available)
      setSelected(available[0].address)
      setWallet(next)
    } catch {
      setConnectionError('Wallet connection was canceled or unavailable.')
    } finally {
      setConnecting(false)
    }
  }

  function disconnect() {
    active.current = undefined
    observedAccounts.current = []
    setWallet(undefined)
    setAccounts([])
    setSelected('')
  }

  const [revision, setRevision] = useState(0)
  const [load, setLoad] = useState<{ address: string; snapshot?: AccountSnapshot; error?: string }>()
  useEffect(() => {
    if (!payer) return
    const request = new AbortController()
    void bankingRuntime.runPromise(Effect.match(readAccount(payer), {
      onSuccess: snapshot => ({ address: payer, snapshot }),
      onFailure: error => ({ address: payer, error: error.message }),
    }), { signal: request.signal }).then(
      result => { if (!request.signal.aborted) setLoad(result) },
      () => { if (!request.signal.aborted) setLoad({ address: payer, error: 'Account data is unavailable.' }) },
    )
    return () => request.abort()
  }, [payer, revision])

  const current = payer && load?.address === payer ? load : undefined
  const refresh = () => setRevision(value => value + 1)

  function navigate(next: string) {
    setSection(next)
    setMenuOpen(false)
  }

  function focusWallet() {
    navigate('accounts')
    const target = wallet ? walletPanel.current : connectTarget.current ?? walletPanel.current
    target?.focus()
  }

  function openTransfer() {
    setMenuOpen(false)
    if (!connection) {
      focusWallet()
      return
    }
    transferDialog.current?.showModal()
  }

  return (
    <div className="shell" id="overview">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <button className="icon-button mobile-menu" type="button" aria-controls="sidebar"
          aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          onClick={() => setMenuOpen(open => !open)}>{menuOpen ? <X /> : <Menu />}</button>
        <a className="brand mobile-brand" href="/" aria-label="Ravfia home">
          <img src="/ravfia.jpeg" alt="" /> <b>RAVFIA</b>
        </a>
        <nav className="header-nav" aria-label="Quick navigation">
          {nav.map(({ name, id }) => (
            <a key={id} href={`#${id}`} aria-current={section === id ? 'location' : undefined}
              onClick={() => navigate(id)}>{name}</a>
          ))}
          <a href="#services" aria-current={section === 'services' ? 'location' : undefined}
            onClick={() => navigate('services')}>Lending</a>
        </nav>
        <button className="wallet-trigger" type="button" onClick={focusWallet}>
          <WalletIcon aria-hidden="true" /> <span>{connection ? connection.wallet.name : 'Connect wallet'}</span>
        </button>
      </header>
      <aside className="sidebar" id="sidebar" data-open={menuOpen}>
        <a className="brand desktop-brand" href="/" aria-label="Ravfia home">
          <img src="/ravfia.jpeg" alt="" />
          <span><b>RAVFIA</b><small>Solana wallet</small></span>
        </a>
        <nav className="main-nav" aria-label="Workspace navigation">
          <div className="nav-group">
            <h2>Wallet</h2>
            {nav.map(({ name, id, Icon }) => (
              <a key={id} href={`#${id}`} aria-current={section === id ? 'location' : undefined}
                onClick={() => navigate(id)}><Icon aria-hidden="true" />{name}</a>
            ))}
          </div>
          <div className="nav-group">
            <h2>Move money</h2>
            <button type="button" onClick={openTransfer}><ArrowDownUp aria-hidden="true" />Transfers</button>
          </div>
          <div className="nav-group">
            <h2>Borrow</h2>
            <a href="#services" aria-current={section === 'services' ? 'location' : undefined}
              onClick={() => navigate('services')}><Layers aria-hidden="true" />Lending</a>
          </div>
        </nav>
      </aside>

      <main className="workspace" id="main" tabIndex={-1}>
        <div className="page-head">
          <div><h1>Wallet overview</h1><p>Your balances and recent account activity.</p></div>
          <span className="network">Solana devnet</span>
        </div>

        <div className="top-grid">
          <section className="balance-card" aria-labelledby="balance-title">
            <div>
              <div className="balance-label">
                <h2 id="balance-title">Total balance</h2>
                {current?.snapshot && (
                  <button className="icon-button" type="button" aria-label={showBalance ? 'Hide balance' : 'Show balance'}
                    onClick={() => setShowBalance(show => !show)}>{showBalance ? <Eye /> : <EyeOff />}</button>
                )}
              </div>
              <strong className="balance-display">{current?.snapshot ? (showBalance ? formatSol(current.snapshot.balance) : '••••') : '—'} <small>SOL</small></strong>
              <p className="balance-caption">{connection ? 'Available in the selected wallet account' : 'Connect your wallet to view your balance'}</p>
            </div>
            <span className="balance-meta"><WalletIcon aria-hidden="true" /> Native SOL</span>
          </section>
          <section className="panel quick-panel" aria-labelledby="quick-title">
            <h2 id="quick-title">Quick actions</h2>
            <div className="quick-grid">
              <button type="button" onClick={openTransfer}><ArrowDownUp aria-hidden="true" /> Transfer SOL</button>
              <button type="button" onClick={focusWallet}><WalletIcon aria-hidden="true" /> Manage wallet</button>
              <a href="#activity" onClick={() => navigate('activity')}><ActivityIcon aria-hidden="true" /> View activity</a>
              <a href="#services" onClick={() => navigate('services')}><Layers aria-hidden="true" /> View lending</a>
            </div>
          </section>
        </div>

        <section className="section" id="accounts" aria-labelledby="accounts-title">
          <div className="section-head"><h2 id="accounts-title">Your accounts</h2></div>
          <section className="panel wallet-card" ref={walletPanel} tabIndex={-1} aria-labelledby="wallet-title">
            <div className="wallet-heading">
              <span className="tile-icon"><WalletIcon aria-hidden="true" /></span>
              <div><h3 id="wallet-title">Solana wallet</h3><p>{wallet ? wallet.name : 'Wallet Standard'}</p></div>
            </div>
            {wallet ? (
              <>
                {account && <label className="sr-only" htmlFor="account">Wallet account</label>}
                {account && <select id="account" value={account.address} onChange={event => {
                  active.current = undefined
                  setSelected(event.target.value)
                }}>
                  {accounts.map(item => <option key={item.address}>{item.address}</option>)}
                </select>}
                <button className="text-button" type="button" onClick={disconnect}>Disconnect</button>
              </>
            ) : wallets.length ? (
              <label className="wallet-select">
                <span>Select a devnet wallet</span>
                <select ref={connectTarget} value="" disabled={connecting} onChange={event => void connect(Number(event.target.value))}>
                  <option value="" disabled>{connecting ? 'Connecting…' : 'Choose a wallet'}</option>
                  {wallets.map((option, index) => <option key={index} value={index}>{option.name}</option>)}
                </select>
              </label>
            ) : (
              <p>Install or unlock a Wallet Standard browser wallet that supports Solana devnet and v0 signing.</p>
            )}
            {connectionError && <p className="error" role="alert">{connectionError}</p>}
            {wallet && !connection && <p>Switch your wallet to an available devnet account.</p>}
          </section>
        </section>

        <section className="section" id="activity" aria-labelledby="activity-title">
          <div className="section-head">
            <h2 id="activity-title">Recent transactions</h2>
            <button className="text-button" type="button" onClick={refresh} disabled={!connection}><RefreshCw size={16} /> Refresh</button>
          </div>
          <div className="panel activity-panel">
            <Activity connected={Boolean(connection)} snapshot={current?.snapshot} error={current?.error} />
          </div>
        </section>

        <section className="section" id="services" aria-labelledby="lending-title">
          <div className="section-head"><h2 id="lending-title">Lending</h2></div>
          <div className="panel lending-card">
            <span className="tile-icon"><Layers aria-hidden="true" /></span>
            <div><h3>Loan lookup</h3><p>Read a Ravfia loan account on Devnet.</p><a className="text-button" href="/lending">Look up a loan</a></div>
          </div>
        </section>
      </main>

      <dialog className="transfer-dialog" ref={transferDialog} aria-labelledby="transfer-title">
        <button className="icon-button dialog-close" type="button" aria-label="Close transfer"
          onClick={() => transferDialog.current?.close()}><X /></button>
        <TransferPanel key={payer ?? 'disconnected'} connection={connection} getConnection={() => active.current}
          canSign={candidate => observedAccounts.current.some(item => item.address === candidate.account.address)}
          onConfirmed={refresh} />
      </dialog>
    </div>
  )
}

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const shorten = (value: string) => `${value.slice(0, 10)}…${value.slice(-6)}`

function Activity({ connected, snapshot, error }: { connected: boolean; snapshot?: AccountSnapshot; error?: string }) {
  if (error) return <p className="empty error" role="alert">{error}</p>
  if (!snapshot?.activity.length) {
    return (
      <p className="empty" role="status">
        {connected ? (snapshot ? 'No transactions for this account on devnet yet.' : 'Loading devnet activity…') :
          'Connect a wallet to see its Solana devnet transactions.'}
      </p>
    )
  }
  return (
    <table className="activity">
      <thead><tr><th scope="col">Date (UTC)</th><th scope="col">Signature</th><th scope="col">Status</th></tr></thead>
      <tbody>{snapshot.activity.map(item => (
        <tr key={item.signature}>
          <td>{item.blockTime == null ? '—' : date.format(Number(item.blockTime) * 1000)}</td>
          <td><a href={explorerUrl(item.signature)} target="_blank" rel="noreferrer">
            <span className="signature">{shorten(item.signature)}</span><ArrowUpRight size={15} aria-hidden="true" />
          </a></td>
          <td>{item.err ? 'Failed' : item.confirmationStatus === 'finalized' ? 'Finalized' : 'Confirmed'}</td>
        </tr>
      ))}</tbody>
    </table>
  )
}

function TransferPanel({ connection, getConnection, canSign, onConfirmed }: {
  connection?: Connection
  getConnection: () => Connection | undefined
  canSign: (connection: Connection) => boolean
  onConfirmed: () => void
}) {
  const [recipient, setRecipient] = useState('')
  const [amount, setAmount] = useState('')
  const [review, setReview] = useState<PreparedTransfer>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState('')
  const [receipt, setReceipt] = useState<{ signature: string; status: string }>()
  const locked = useRef(false)

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!connection || locked.current) return
    locked.current = true
    setBusy('Simulating…')
    setError('')
    try {
      const result = await bankingRuntime.runPromise(Effect.result(
        prepareTransfer({ recipient: recipient.trim(), amount: amount.trim() }, address(connection.account.address)),
      ))
      if (result._tag === 'Success') setReview(result.success)
      else setError(result.failure.message)
    } catch {
      setError('Transfer review is temporarily unavailable.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function approve() {
    const current = getConnection()
    if (!current || !review || !connection || current.wallet !== connection.wallet ||
      current.account.address !== connection.account.address || locked.current) return
    locked.current = true
    setBusy('Waiting for wallet…')
    setError('')
    let signedBytes: Uint8Array | undefined
    try {
      const [result] = await current.wallet.features['solana:signTransaction'].signTransaction({
        account: current.account,
        chain,
        transaction: Uint8Array.from(getTransactionEncoder().encode(review.transaction)),
      })
      signedBytes = result?.signedTransaction
      if (!signedBytes) setError('The wallet did not return a signed transaction.')
    } catch {
      setError('The wallet did not approve the transfer.')
    }

    try {
      if (!signedBytes) return
      const signed = await bankingRuntime.runPromise(Effect.result(
        verifySignedTransaction(review.transaction, signedBytes, address(current.account.address)),
      ))
      if (signed._tag === 'Failure') {
        setError(signed.failure.message)
        return
      }
      const latest = getConnection()
      if (!canSign(current) || latest?.account.address !== current.account.address || latest.wallet !== current.wallet) {
        setError('The active wallet changed. Review the transfer again.')
        setReview(undefined)
        return
      }
      const { signature, wire } = signed.success
      setReceipt({ signature, status: 'Checking devnet for confirmation…' })
      setReview(undefined)
      setBusy('Confirming…')
      await bankingRuntime.runPromise(Effect.result(broadcastTransfer(wire)))
      const result = await bankingRuntime.runPromise(Effect.result(watchTransfer(signature)))
      const status = result._tag === 'Failure' ? 'unknown' : result.success
      setReceipt({ signature, status: {
        confirmed: 'Confirmed on devnet',
        failed: 'Devnet recorded the transaction as failed',
        unknown: 'Confirmation unavailable. Check the signature before sending again.',
      }[status] })
      if (status === 'confirmed') onConfirmed()
    } catch {
      setReceipt(previous => previous && { ...previous, status: 'Confirmation unavailable. Check the signature before sending again.' })
      setError('Could not complete the transfer workflow.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  return (
    <section className="transfer" id="transfer-panel" tabIndex={-1} aria-labelledby="transfer-title">
      <h2 id="transfer-title">Transfer</h2>
      {receipt ? (
        <div className="receipt">
          <p role="status">{receipt.status}</p>
          <a href={explorerUrl(receipt.signature)} target="_blank" rel="noreferrer">
            View in Solana Explorer <ArrowUpRight size={17} />
          </a>
          <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => {
            setReceipt(undefined)
            setError('')
            setRecipient('')
            setAmount('')
          }}>New transfer</button>
        </div>
      ) : review ? (
        <div className="review">
          <h3>Review devnet transfer</h3>
          <dl>
            <dt>To</dt><dd className="full-address">{review.recipient}</dd>
            <dt>Amount</dt><dd>{formatSol(review.amount)} SOL</dd>
            <dt>Network fee</dt><dd>{formatSol(review.fee)} SOL</dd>
          </dl>
          <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => void approve()}>{busy || 'Approve in wallet'}</button>
          <button className="text-button" type="button" disabled={Boolean(busy)} onClick={() => {
            setReview(undefined)
            setError('')
          }}>Edit transfer</button>
        </div>
      ) : (
        <form onSubmit={event => void prepare(event)}>
          <label>To<input id="recipient" value={recipient} onChange={event => setRecipient(event.target.value)}
            placeholder="Solana address" maxLength={44} autoComplete="off" spellCheck={false} required disabled={Boolean(busy)} /></label>
          <label>Amount <span className="currency">SOL</span><input value={amount} onChange={event => setAmount(event.target.value)}
            placeholder="0.00" inputMode="decimal" autoComplete="off" maxLength={20} required disabled={Boolean(busy)} /></label>
          <button className="primary" type="submit" disabled={!connection || Boolean(busy)}>{busy || (connection ? 'Continue' : 'Connect a wallet to continue')}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
