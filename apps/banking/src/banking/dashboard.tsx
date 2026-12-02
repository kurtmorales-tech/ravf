import { Link } from '@tanstack/react-router'
import { Brand } from '../site'
import { address, getTransactionEncoder, isAddress, isSignature, signature } from '@solana/kit'
import { Effect } from 'effect'
import { Activity as ActivityIcon, ArrowDownUp, ArrowUpRight, Eye, EyeOff, FileCode, Layers, LayoutDashboard, Menu, RefreshCw, Wallet as WalletIcon, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import {
  bankingRuntime, broadcastTransfer, chain, checkTransferLifetime, explorerUrl, formatSol, prepareTransfer,
  readAccount, readHistory, verifySignedTransaction, watchTransfer,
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
  const [walletChoice, setWalletChoice] = useState<Wallet>()
  const [wallet, setWallet] = useState<Wallet>()
  const [accounts, setAccounts] = useState<readonly WalletAccount[]>([])
  const [selected, setSelected] = useState('')
  const [connecting, setConnecting] = useState(false)
  const connectingLock = useRef(false)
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
      const next = wallet.chains.includes(chain) ? compatibleAccounts(change.accounts ?? wallet.accounts) : []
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

  const walletChoiceIndex = walletChoice ? wallets.indexOf(walletChoice) : -1

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (connectingLock.current) return
    const next = wallets[walletChoiceIndex]
    if (!next) return
    connectingLock.current = true
    setConnecting(true)
    setConnectionError('')
    try {
      const result = await next.features['standard:connect'].connect()
      const available = next.chains.includes(chain) ? compatibleAccounts(result.accounts) : []
      if (available.length === 0) {
        setConnectionError('Switch your wallet to a Solana Devnet account, then try again.')
        return
      }
      observedAccounts.current = available
      setAccounts(available)
      setSelected(available[0].address)
      setWallet(next)
    } catch {
      setConnectionError('Could not connect. Unlock your wallet and approve the connection to try again.')
    } finally {
      connectingLock.current = false
      setConnecting(false)
    }
  }

  function disconnect() {
    active.current = undefined
    observedAccounts.current = []
    setWallet(undefined)
    setLoad(undefined)
    setHistory(undefined)
    setHistoryCursors([undefined])
    setShowBalance(true)
    setWalletChoice(undefined)
    setAccounts([])
    setSelected('')
  }

  const [revision, setRevision] = useState(0)
  const [load, setLoad] = useState<{ address: string; snapshot?: AccountSnapshot; error?: string }>()
  const [historySort, setHistorySort] = useState<'asc' | 'desc'>('desc')
  const [historyCursors, setHistoryCursors] = useState<(string | undefined)[]>([undefined])
  const [history, setHistory] = useState<{
    address: string
    page?: Effect.Success<ReturnType<typeof readHistory>>
    error?: string
  }>()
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

  useEffect(() => {
    if (!payer) return
    const interval = window.setInterval(() => setRevision(value => value + 1), 30_000)
    return () => window.clearInterval(interval)
  }, [payer])

  useEffect(() => {
    setHistory(undefined)
    setHistoryCursors([undefined])
  }, [payer])

  const historyCursor = historyCursors.at(-1)
  useEffect(() => {
    if (!payer) return
    const request = new AbortController()
    void bankingRuntime.runPromise(Effect.result(readHistory(payer, historySort, historyCursor)),
      { signal: request.signal }).then(
      result => {
        if (request.signal.aborted) return
        setHistory(result._tag === 'Success'
          ? { address: payer, page: result.success }
          : { address: payer, error: result.failure.message })
      },
      () => { if (!request.signal.aborted) setHistory({ address: payer, error: 'Complete history is unavailable.' }) },
    )
    return () => request.abort()
  }, [payer, historySort, historyCursor, revision])

  const current = payer && load?.address === payer ? load : undefined
  const currentHistory = payer && history?.address === payer ? history : undefined
  const refresh = () => {
    setLoad(undefined)
    setHistory(undefined)
    setRevision(value => value + 1)
  }

  const changeHistorySort = (sort: 'asc' | 'desc') => {
    setHistory(undefined)
    setHistoryCursors([undefined])
    setHistorySort(sort)
  }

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
    if (connection) transferDialog.current?.showModal()
  }

  return (
    <div className="shell" id="overview">
      <a className="skip-link" href="#main">Skip to content</a>
      <header className="topbar">
        <button className="icon-button mobile-menu" type="button" aria-controls="sidebar"
          aria-expanded={menuOpen} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'}
          onClick={() => setMenuOpen(open => !open)}>{menuOpen ? <X /> : <Menu />}</button>
        <Brand className="brand mobile-brand" />
        <nav className="header-nav" aria-label="Quick navigation">
          {nav.map(({ name, id }) => (
            <a key={id} href={`#${id}`} aria-current={section === id ? 'location' : undefined}
              onClick={() => navigate(id)}>{name}</a>
          ))}
          <Link to="/lending">Loan lookup</Link>
          <Link to="/tokens">RVCN &amp; RFCN</Link>
          <Link to="/developers">Documentation</Link>
        </nav>
        <button className="wallet-trigger" type="button" onClick={focusWallet}>
          <WalletIcon aria-hidden="true" /> <span>{wallet ? 'Wallet accounts' : 'Wallet setup'}</span>
        </button>
      </header>
      <aside className="sidebar" id="sidebar" data-open={menuOpen}>
        <Brand className="brand desktop-brand" />
        <nav className="main-nav" aria-label="Wallet navigation">
          <div className="nav-group">
            <h2>Wallet</h2>
            {nav.map(({ name, id, Icon }) => (
              <a key={id} href={`#${id}`} aria-current={section === id ? 'location' : undefined}
                onClick={() => navigate(id)}><Icon aria-hidden="true" />{name}</a>
            ))}
            <Link to="/lending"><Layers aria-hidden="true" />Loan lookup</Link>
            <Link to="/tokens"><Layers aria-hidden="true" />RVCN &amp; RFCN</Link>
            <Link to="/developers"><FileCode aria-hidden="true" />Documentation</Link>
          </div>
        </nav>
      </aside>

      <main className="workspace" id="main" tabIndex={-1}>
        <div className="page-head">
          <div><h1>Solana wallet</h1><p>Check your balance, see recent transactions, and send test SOL.</p></div>
          <span className="network">Solana Devnet</span>
        </div>

        <div className="top-grid">
          <section className="balance-card" aria-labelledby="balance-title">
            <div>
              <div className="balance-label">
                <h2 id="balance-title">Account balance</h2>
                {current?.snapshot?.balance !== undefined && (
                  <button className="icon-button" type="button" aria-label={showBalance ? 'Hide balance' : 'Show balance'}
                    onClick={() => setShowBalance(show => !show)}>{showBalance ? <Eye /> : <EyeOff />}</button>
                )}
              </div>
              <strong className="balance-display">{current?.snapshot?.balance !== undefined ? (showBalance ? formatSol(current.snapshot.balance) : '••••') : '—'} <small>SOL</small></strong>
              <p className="balance-caption" role={current?.error || current?.snapshot?.balanceError ? 'alert' : undefined}>{current?.snapshot?.balanceError ?? current?.error ?? (current?.snapshot?.balance !== undefined ? `Updated ${new Date(current.snapshot.observedAt).toLocaleTimeString()} · confirmed slot ${current.snapshot.slot}` : connection ? 'Loading the selected account…' : 'Connect a wallet to check your balance.')}</p>
            </div>
          </section>
          <section className="panel quick-panel" aria-labelledby="quick-title">
            <h2 id="quick-title">Quick actions</h2>
            <div className="quick-grid">
              <button type="button" onClick={openTransfer} disabled={!connection}
                aria-describedby={connection ? undefined : 'transfer-help'}><ArrowDownUp aria-hidden="true" /> Send test SOL</button>
              <button type="button" onClick={focusWallet}><WalletIcon aria-hidden="true" /> {wallet ? 'Wallet accounts' : 'Wallet setup'}</button>
              <a href="#activity" onClick={() => navigate('activity')}><ActivityIcon aria-hidden="true" /> Recent transactions</a>
              <Link to="/lending"><Layers aria-hidden="true" /> Loan lookup</Link>
            </div>
            {!connection && <p className="transfer-help" id="transfer-help">Connect a wallet to send test SOL.</p>}
          </section>
        </div>

        <section className="section" id="accounts" aria-labelledby="accounts-title">
          <div className="section-head"><h2 id="accounts-title">Wallet accounts</h2></div>
          <section className="panel wallet-card" ref={walletPanel} tabIndex={-1} aria-labelledby="wallet-title">
            <div className="wallet-heading">
              <span className="tile-icon"><WalletIcon aria-hidden="true" /></span>
              <div><h3 id="wallet-title">{wallet ? wallet.name : 'Connect a wallet'}</h3><p>{wallet ? 'Connected to Ravfia' : 'Solana Devnet'}</p></div>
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
                <button className="text-button" type="button" onClick={disconnect}>Disconnect from Ravfia</button>
              </>
            ) : wallets.length ? (
              <form className="wallet-select" onSubmit={event => void connect(event)}>
                <label htmlFor="wallet-choice">Browser wallet</label>
                <select id="wallet-choice" ref={connectTarget} value={walletChoiceIndex < 0 ? '' : walletChoiceIndex} disabled={connecting}
                  onChange={event => setWalletChoice(wallets[Number(event.target.value)])}>
                  <option value="" disabled>Choose a wallet</option>
                  {wallets.map((option, index) => <option key={index} value={index}>{option.name}</option>)}
                </select>
                <button className="primary" type="submit" disabled={walletChoiceIndex < 0 || connecting}>
                  {connecting ? 'Connecting…' : 'Connect wallet'}
                </button>
              </form>
            ) : (
              <p>Install or unlock a browser wallet that supports Solana Devnet, then select it here to connect.</p>
            )}
            {connectionError && <p className="error" role="alert">{connectionError}</p>}
            {wallet && !connection && <p>Switch to a Solana Devnet account in your wallet.</p>}
          </section>
        </section>

        <section className="section" id="activity" aria-labelledby="activity-title">
          <div className="section-head">
            <h2 id="activity-title">{currentHistory?.page ? 'Wallet history' : 'Recent transactions'}</h2>
            <button className="text-button" type="button" onClick={refresh} disabled={!connection || !current}>
              <RefreshCw size={16} aria-hidden="true" /> {connection && !current ? 'Loading…' : 'Refresh transactions'}
            </button>
          </div>
          <div className="panel activity-panel">
            {currentHistory?.page && <div className="history-controls" aria-label="History controls">
              <label htmlFor="history-sort">Sort by time</label>
              <select id="history-sort" value={historySort} onChange={event => changeHistorySort(event.target.value as 'asc' | 'desc')}>
                <option value="desc">Newest first</option><option value="asc">Oldest first</option>
              </select>
            </div>}
            {currentHistory?.error && <p className="history-notice" role="status">{currentHistory.error} Recent activity for this address appears below when available.</p>}
            <Activity connected={Boolean(connection)}
              activity={currentHistory?.page?.data ?? current?.snapshot?.activity}
              loaded={Boolean(currentHistory?.page || current?.snapshot)}
              error={currentHistory?.page ? undefined : current?.error ?? current?.snapshot?.activityError} />
            {currentHistory?.page && <div className="history-controls history-pages">
              <button className="text-button" type="button" disabled={historyCursors.length === 1} onClick={() => {
                setHistory(undefined)
                setHistoryCursors(cursors => cursors.slice(0, -1))
              }}>{historySort === 'desc' ? 'Newer page' : 'Older page'}</button>
              <button className="text-button" type="button" disabled={!currentHistory.page?.paginationToken} onClick={() => {
                setHistory(undefined)
                setHistoryCursors(cursors => [...cursors, currentHistory.page!.paginationToken!])
              }}>{historySort === 'desc' ? 'Older page' : 'Newer page'}</button>
            </div>}
          </div>
        </section>

      </main>

      <dialog className="transfer-dialog" ref={transferDialog} aria-labelledby="transfer-title">
        <button className="icon-button dialog-close" type="button" aria-label="Close transfer"
          onClick={() => transferDialog.current?.close()}><X /></button>
        <TransferPanel key={payer ?? 'disconnected'} connection={connection} getConnection={() => active.current}
          canSign={candidate => candidate.wallet.chains.includes(chain) && observedAccounts.current.some(item => item.address === candidate.account.address)}
          onConfirmed={refresh} />
      </dialog>
    </div>
  )
}

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const shorten = (value: string) => `${value.slice(0, 10)}…${value.slice(-6)}`

type ActivityRow = NonNullable<AccountSnapshot['activity']>[number]

function Activity({ connected, activity, loaded, error }: {
  connected: boolean; activity?: readonly ActivityRow[]; loaded: boolean; error?: string
}) {
  if (error) return <p className="empty error" role="alert">{error}</p>
  if (!activity?.length) {
    return (
      <p className="empty" role="status">
        {connected ? (loaded ? 'No transactions for this account on devnet yet.' : 'Loading devnet activity…') :
          'Connect a wallet to see its Solana Devnet transactions.'}
      </p>
    )
  }
  return (
    <table className="activity">
      <thead><tr><th scope="col">Date (UTC)</th><th scope="col">Signature</th><th scope="col">Status</th></tr></thead>
      <tbody>{activity.map(item => (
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

type Receipt = { signature: string; status: 'unknown' | 'confirmed' | 'failed' | 'rejected' }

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
  const [receipt, setReceipt] = useState<Receipt>()
  const locked = useRef(false)
  const receiptKey = connection ? `ravfia:devnet:receipt:${connection.account.address}` : undefined

  useEffect(() => {
    if (!receiptKey) return
    try {
      const saved = JSON.parse(sessionStorage.getItem(receiptKey) ?? 'null')
      if (saved && isSignature(saved.signature) && ['unknown', 'confirmed', 'failed', 'rejected'].includes(saved.status)) {
        setReceipt(saved)
      }
    } catch { /* Storage may be unavailable. */ }
  }, [receiptKey])

  function saveReceipt(next: Receipt) {
    setReceipt(next)
    if (receiptKey) {
      try { sessionStorage.setItem(receiptKey, JSON.stringify(next)) } catch { /* The visible receipt remains usable. */ }
    }
  }

  function sameConnection(candidate: Connection) {
    const active = getConnection()
    return active?.wallet === candidate.wallet && active.account.address === candidate.account.address && canSign(candidate)
  }

  async function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!connection || locked.current) return
    locked.current = true
    setBusy('Checking transfer…')
    setError('')
    try {
      const result = await bankingRuntime.runPromise(Effect.result(
        prepareTransfer({ recipient: recipient.trim(), amount: amount.trim() }, address(connection.account.address)),
      ))
      if (!sameConnection(connection)) {
        setError('The active wallet changed. Review the transfer again.')
        return
      }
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
    if (!connection || !review || !sameConnection(connection) || locked.current) return
    locked.current = true
    setBusy('Checking the reviewed transfer…')
    setError('')
    try {
      const valid = await bankingRuntime.runPromise(Effect.result(checkTransferLifetime(review)))
      if (valid._tag === 'Failure') {
        setError(valid.failure.message)
        setReview(undefined)
        return
      }
      if (!sameConnection(connection)) {
        setError('The active wallet changed. Review the transfer again.')
        setReview(undefined)
        return
      }
      setBusy('Waiting for wallet…')
      const [result] = await connection.wallet.features['solana:signTransaction'].signTransaction({
        account: connection.account, chain,
        transaction: Uint8Array.from(getTransactionEncoder().encode(review.transaction)),
      })
      if (!result?.signedTransaction) {
        setError('The wallet did not return a signed transaction.')
        return
      }
      const verified = await bankingRuntime.runPromise(Effect.result(
        verifySignedTransaction(review.transaction, result.signedTransaction, address(connection.account.address)),
      ))
      if (verified._tag === 'Failure') {
        setError(verified.failure.message)
        return
      }
      const stillValid = await bankingRuntime.runPromise(Effect.result(checkTransferLifetime(review)))
      if (stillValid._tag === 'Failure') {
        setError(stillValid.failure.message)
        setReview(undefined)
        return
      }
      if (!sameConnection(connection)) {
        setError('The active wallet changed. Review the transfer again.')
        setReview(undefined)
        return
      }
      const { signature: transferSignature, wire } = verified.success
      saveReceipt({ signature: transferSignature, status: 'unknown' })
      setReview(undefined)
      setBusy('Confirming on Solana Devnet…')
      // Save the known signature before the request so a lost response can be reconciled.
      const broadcast = await bankingRuntime.runPromise(Effect.result(broadcastTransfer(wire)))
      if (broadcast._tag === 'Failure' && broadcast.failure._tag === 'BroadcastRejected') {
        saveReceipt({ signature: transferSignature, status: 'rejected' })
        setError(broadcast.failure.message)
        return
      }
      const outcome = await bankingRuntime.runPromise(Effect.result(watchTransfer(transferSignature)))
      const status = outcome._tag === 'Failure' ? 'unknown' : outcome.success
      saveReceipt({ signature: transferSignature, status })
      if (status === 'confirmed') onConfirmed()
    } catch {
      setError('The wallet or network could not finish this request. Check any transaction receipt below before trying again.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  async function recheck() {
    if (!receipt || locked.current) return
    locked.current = true
    setBusy('Checking confirmation…')
    setError('')
    try {
      const outcome = await bankingRuntime.runPromise(Effect.result(watchTransfer(signature(receipt.signature))))
      const status = outcome._tag === 'Failure' ? 'unknown' : outcome.success
      saveReceipt({ signature: receipt.signature, status })
      if (status === 'confirmed') onConfirmed()
    } catch {
      setError('Confirmation remains unavailable. Use the existing transaction link to check it.')
    } finally {
      locked.current = false
      setBusy('')
    }
  }

  return (
    <section className="transfer" id="transfer-panel" tabIndex={-1} aria-labelledby="transfer-title">
      <h2 id="transfer-title">Send test SOL</h2>
      {receipt ? (
        <div className="receipt">
          <p role="status">{busy || {
            confirmed: 'Confirmed on Solana Devnet',
            failed: 'Solana Devnet recorded this transaction as failed',
            rejected: 'The transfer was not submitted. You can start another transfer.',
            unknown: 'Confirmation is pending or unavailable. Check this transaction before sending the payment again.',
          }[receipt.status]}</p>
          <a href={explorerUrl(receipt.signature)} target="_blank" rel="noreferrer">
            View transaction in Solana Explorer <ArrowUpRight size={17} />
          </a>
          {receipt.status === 'unknown' && <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => void recheck()}>Check confirmation</button>}
          <button className="primary" type="button" disabled={Boolean(busy) || receipt.status === 'unknown'} onClick={() => {
            if (receiptKey) {
              try { sessionStorage.removeItem(receiptKey) } catch { /* Storage may be disabled. */ }
            }
            setReceipt(undefined)
            setError('')
            setRecipient('')
            setAmount('')
          }}>Start another transfer</button>
        </div>
      ) : review ? (
        <div className="review">
          <h3>Review Devnet transfer</h3>
          <dl>
            <dt>To</dt><dd className="full-address">{review.recipient}</dd>
            <dt>Amount</dt><dd>{formatSol(review.amount)} SOL</dd>
            <dt>Network fee</dt><dd>{formatSol(review.fee)} SOL</dd>
            <dt>Total</dt><dd>{formatSol(review.amount + review.fee)} SOL</dd>
          </dl>
          <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => void approve()}>{busy || 'Open wallet to approve and send'}</button>
          <button className="text-button" type="button" disabled={Boolean(busy)} onClick={() => {
            setReview(undefined)
            setError('')
          }}>Edit transfer</button>
        </div>
      ) : (
        <form onSubmit={event => void prepare(event)}>
          <label>Recipient address<input id="recipient" value={recipient} onChange={event => setRecipient(event.target.value)}
            placeholder="Solana address" maxLength={44} autoComplete="off" spellCheck={false} required disabled={Boolean(busy)} /></label>
          <label>Amount <span className="currency">SOL</span><input value={amount} onChange={event => setAmount(event.target.value)}
            placeholder="0.00" inputMode="decimal" autoComplete="off" maxLength={20} required disabled={Boolean(busy)} /></label>
          <button className="primary" type="submit" disabled={!connection || Boolean(busy)}>{busy || 'Review transfer'}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  )
}
