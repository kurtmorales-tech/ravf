import { Link } from '@tanstack/react-router'
import { Site } from '../site'
import { address, getTransactionEncoder, isAddress } from '@solana/kit'
import { Effect } from 'effect'
import { Activity as ActivityIcon, ArrowDownUp, ArrowRight, ArrowUpRight, ChevronRight, Eye, EyeOff, Layers, LayoutDashboard, RefreshCw, ShieldCheck, Wallet as WalletIcon, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'

import {
  bankingRuntime, broadcastTransfer, chain, explorerUrl, formatSol, prepareTransfer,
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
  const [showBalance, setShowBalance] = useState(true)
  const [wallets, setWallets] = useState<Wallet[]>([])
  const [walletChoice, setWalletChoice] = useState<Wallet>()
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

  const walletChoiceIndex = walletChoice ? wallets.indexOf(walletChoice) : -1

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
      observedAccounts.current = available
      setAccounts(available)
      setSelected(available[0].address)
      setWallet(next)
    } catch {
      setConnectionError('Could not connect. Unlock your wallet and approve the connection to try again.')
    } finally {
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
    void bankingRuntime.runPromise(readAccount(payer), { signal: request.signal }).then(
      snapshot => { if (!request.signal.aborted) setLoad({ address: payer, snapshot }) },
      () => { if (!request.signal.aborted) setLoad({ address: payer, error: 'Account data is unavailable.' }) },
    )
    return () => request.abort()
  }, [payer, revision])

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
  }

  function focusWallet() {
    navigate('accounts')
    const target = wallet ? walletPanel.current : connectTarget.current ?? walletPanel.current
    target?.focus()
  }

  function openTransfer() {
    if (connection) transferDialog.current?.showModal()
  }

  return (
    <Site action={<button className="wallet-trigger" type="button" onClick={focusWallet}>
      <WalletIcon aria-hidden="true" /> <span>{wallet ? 'Wallet accounts' : 'Wallet setup'}</span>
    </button>}>
      <div className="workspace" id="overview">
        <div className="page-head">
          <div><h1>Solana wallet</h1><p>View your wallet accounts, balances, and activity on Devnet.</p></div>
          <button className="primary page-transfer" type="button" onClick={openTransfer} disabled={!connection}
            aria-describedby={connection ? undefined : 'transfer-help'}><ArrowDownUp size={16} aria-hidden="true" />Send test SOL</button>
        </div>
        <nav className="wallet-tabs" aria-label="Wallet sections">
          {nav.map(({ name, id, Icon }) => (
            <a key={id} href={`#${id}`} aria-current={section === id ? 'location' : undefined}
              onClick={() => navigate(id)}><Icon aria-hidden="true" />{name}</a>
          ))}
        </nav>

        <div className="wallet-notice rf-surface" id="transfer-help">
          <span className="tile-icon"><ShieldCheck aria-hidden="true" /></span>
          <p><strong>Devnet only</strong><span>{connection ? 'Wallet transfers don’t repay Ravfina loans.' : 'Connect a wallet to see balances and send test SOL.'}</span></p>
          <Link className="wallet-lookup" to="/lending">Loan lookup <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className="top-grid">
          <section className="balance-card" aria-labelledby="balance-title">
            <div className="balance-label">
              <h2 id="balance-title">Available balance</h2>
              {current?.snapshot?.balance !== undefined && (
                <button className="icon-button" type="button" aria-label={showBalance ? 'Hide balance' : 'Show balance'}
                  onClick={() => setShowBalance(show => !show)}>{showBalance ? <Eye /> : <EyeOff />}</button>
              )}
            </div>
            <strong className="balance-display">{current?.snapshot?.balance !== undefined ? (showBalance ? formatSol(current.snapshot.balance) : '••••') : '—'} <small>SOL</small></strong>
            <p className="balance-caption" role={current?.snapshot?.balanceError ? 'alert' : undefined}>{current?.snapshot?.balanceError ?? (connection ? 'For the selected wallet account' : 'Connect a wallet to check your balance.')}</p>
          </section>
          <section className="panel wallet-summary" aria-labelledby="wallet-summary-title">
            <div className="balance-label"><h2 id="wallet-summary-title">Wallet connection</h2><span className="tile-icon"><WalletIcon aria-hidden="true" /></span></div>
            <p className="wallet-summary-value">{wallet ? wallet.name : 'Not connected'}</p>
            <button className="wallet-lookup" type="button" onClick={focusWallet}>{wallet ? 'Manage accounts' : 'Set up wallet'} <ArrowRight size={16} aria-hidden="true" /></button>
          </section>
        </div>

        <section className="section" id="accounts" aria-labelledby="accounts-title">
          <div className="section-head"><h2 id="accounts-title">Wallet accounts</h2></div>
          <section className="panel wallet-card" ref={walletPanel} tabIndex={-1} aria-labelledby="wallet-title">
            <div className="wallet-heading">
              <span className="tile-icon"><WalletIcon aria-hidden="true" /></span>
              <div><h3 id="wallet-title">{wallet ? wallet.name : 'Connect a wallet'}</h3><p>{wallet ? 'Connected to Ravfina' : 'Solana Devnet'}</p></div>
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
                <button className="text-button" type="button" onClick={disconnect}>Disconnect from Ravfina</button>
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
              <p className="wallet-instructions">Install or unlock a browser wallet that supports Solana Devnet, then select it here to connect.</p>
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
            {currentHistory?.error && <p className="history-notice" role="status">{currentHistory.error} Showing recent transactions for this address only.</p>}
            <Activity key={payer ?? 'disconnected'} connected={Boolean(connection)}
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

      </div>

      <dialog className="transfer-dialog" ref={transferDialog} aria-labelledby="transfer-title">
        <button className="icon-button dialog-close" type="button" aria-label="Close transfer"
          onClick={() => transferDialog.current?.close()}><X /></button>
        <TransferPanel key={payer ?? 'disconnected'} connection={connection} getConnection={() => active.current}
          canSign={candidate => observedAccounts.current.some(item => item.address === candidate.account.address)}
          onConfirmed={refresh} />
      </dialog>
    </Site>
  )
}

const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
const shorten = (value: string) => `${value.slice(0, 10)}…${value.slice(-6)}`

type ActivityRow = NonNullable<AccountSnapshot['activity']>[number]

function activityStatus(item: ActivityRow) {
  if (item.err) return 'Failed'
  switch (item.confirmationStatus) {
    case 'finalized': return 'Finalized'
    case 'confirmed': return 'Confirmed'
    case 'processed': return 'Processed'
    default: return 'Unavailable'
  }
}

function activityDate(item: ActivityRow) {
  return item.blockTime == null ? 'Unavailable' : date.format(Number(item.blockTime) * 1000)
}

function Activity({ connected, activity, loaded, error }: {
  connected: boolean; activity?: readonly ActivityRow[]; loaded: boolean; error?: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [detail, setDetail] = useState<ActivityRow>()
  const closeButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (detail && dialog.current && !dialog.current.open) {
      dialog.current.showModal()
      closeButton.current?.focus()
    }
  }, [detail])

  if (error) return <p className="empty error" role="alert">{error}</p>
  if (!activity?.length) return <div className="activity-empty" role="status">
    <span className="tile-icon"><ActivityIcon aria-hidden="true" /></span>
    <div><p>{connected ? (loaded ? 'No transactions yet' : 'Loading activity…') : 'No wallet activity to show'}</p>
      <p>{connected ? (loaded ? 'This account has no transactions on Devnet.' : 'Reading transactions from Solana Devnet.') : 'Connect a wallet to see its Solana Devnet transactions.'}</p></div>
  </div>
  return <>
    <ul className="activity-list" aria-label="Solana Devnet transactions">{activity.map(item => {
      const status = activityStatus(item)
      return <li key={item.signature}>
        <button className="activity-row" type="button" aria-haspopup="dialog" onClick={() => setDetail(item)}>
          <span className="tile-icon"><ActivityIcon aria-hidden="true" /></span>
          <span className="activity-id"><span className="signature">{shorten(item.signature)}</span><small>{activityDate(item)}</small></span>
          <span className="activity-status" data-tone={status === 'Failed' ? 'error' : status === 'Finalized' ? 'success' : 'neutral'}>{status}</span>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </li>
    })}</ul>
    <dialog className="activity-dialog" ref={dialog} aria-labelledby="transaction-detail-title" onClose={() => setDetail(undefined)}>
      {detail && <>
        <div className="activity-dialog-head">
          <span className="tile-icon"><ActivityIcon aria-hidden="true" /></span>
          <div><h2 id="transaction-detail-title">Transaction details</h2><p>Solana Devnet</p></div>
          <button ref={closeButton} type="button" className="icon-button" aria-label="Close transaction details" onClick={() => dialog.current?.close()}><X aria-hidden="true" /></button>
        </div>
        <dl className="activity-fields">
          <div><dt>Status</dt><dd>{activityStatus(detail)}</dd></div>
          <div><dt>Date (UTC)</dt><dd>{activityDate(detail)}</dd></div>
          <div><dt>Signature</dt><dd className="signature">{detail.signature}</dd></div>
        </dl>
        <a className="rf-button rf-accent" href={explorerUrl(detail.signature)} target="_blank" rel="noreferrer">View on Solana Explorer <ArrowUpRight size={16} aria-hidden="true" /></a>
      </>}
    </dialog>
  </>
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
    setBusy('Checking transfer…')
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
        unknown: 'Confirmation unavailable. Check Solana Explorer before sending again.',
      }[status] })
      if (status === 'confirmed') onConfirmed()
    } catch {
      setReceipt(previous => previous && { ...previous, status: 'Confirmation unavailable. Check Solana Explorer before sending again.' })
      setError('Could not send the transfer.')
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
          <p role="status">{receipt.status}</p>
          <a href={explorerUrl(receipt.signature)} target="_blank" rel="noreferrer">
            View transaction in Solana Explorer <ArrowUpRight size={17} />
          </a>
          <button className="primary" type="button" disabled={Boolean(busy)} onClick={() => {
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
