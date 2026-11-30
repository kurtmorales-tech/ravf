import { isAddress } from '@solana/kit'
import { chain } from './solana.ts'

export interface WalletAccount {
  readonly address: string
  readonly chains: readonly string[]
  readonly features: readonly string[]
}

interface ConnectFeature {
  connect(): Promise<{ accounts: readonly WalletAccount[] }>
}

interface EventsFeature {
  on(event: 'change', listener: (change: { accounts?: readonly WalletAccount[] }) => void): () => void
}

interface SignFeature {
  supportedTransactionVersions: readonly (number | 'legacy')[]
  signTransaction(input: {
    account: WalletAccount
    chain: typeof chain
    transaction: Uint8Array
  }): Promise<readonly { signedTransaction: Uint8Array }[]>
}

export interface Wallet {
  readonly name: string
  readonly chains: readonly string[]
  readonly accounts: readonly WalletAccount[]
  readonly features: {
    'standard:connect': ConnectFeature
    'standard:events': EventsFeature
    'solana:signTransaction': SignFeature
  }
}

interface Registration {
  register(...wallets: Wallet[]): () => void
}

export function discoverWallets(onChange: (wallets: Wallet[]) => void) {
  const known = new Set<Wallet>()
  const registration: Registration = Object.freeze({
    register(...wallets: Wallet[]) {
      const compatible = wallets.filter(wallet =>
        Array.isArray(wallet?.chains) && wallet.chains.includes(chain) &&
        typeof wallet.features?.['standard:connect']?.connect === 'function' &&
        typeof wallet.features?.['standard:events']?.on === 'function' &&
        typeof wallet.features?.['solana:signTransaction']?.signTransaction === 'function' &&
        Array.isArray(wallet.features['solana:signTransaction'].supportedTransactionVersions) &&
        wallet.features['solana:signTransaction'].supportedTransactionVersions.includes(0),
      )
      compatible.forEach(wallet => known.add(wallet))
      onChange([...known])
      return () => {
        compatible.forEach(wallet => known.delete(wallet))
        onChange([...known])
      }
    },
  })
  const register = (event: Event) => {
    const callback = (event as CustomEvent<(api: Registration) => void>).detail
    if (typeof callback === 'function') callback(registration)
  }
  window.addEventListener('wallet-standard:register-wallet', register)
  window.dispatchEvent(new CustomEvent('wallet-standard:app-ready', { detail: registration }))
  return () => window.removeEventListener('wallet-standard:register-wallet', register)
}

export function compatibleAccounts(accounts: readonly WalletAccount[]) {
  return accounts.filter(account =>
    isAddress(account?.address) && Array.isArray(account.chains) && account.chains.includes(chain) &&
    Array.isArray(account.features) && account.features.includes('solana:signTransaction'),
  )
}
