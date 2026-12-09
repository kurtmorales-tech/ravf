#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

[[ $# -eq 0 ]] || fail 'Usage: scripts/deploy-devnet.sh (no arguments)'
wallet_json=${SOLANA_DEVNET_KEYPAIR-}
export -n wallet_json
unset SOLANA_DEVNET_KEYPAIR
[[ -n $wallet_json ]] || fail 'Set SOLANA_DEVNET_KEYPAIR in the private deployment environment.'

# Anchor maps this cluster to https://api.devnet.solana.com.
readonly cluster=devnet
unset ANCHOR_PROVIDER_URL ANCHOR_WALLET
export NO_DNA=1

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
artifact=$repo_dir/target/deploy/ravf_lending.so
[[ -f $artifact && -s $artifact ]] ||
  fail 'Build first with cargo build-sbf --manifest-path programs/ravf-lending/Cargo.toml --arch v2 --tools-version v1.57.'
command -v anchor >/dev/null || fail 'Anchor CLI 1.2.2 is required.'
command -v solana-keygen >/dev/null || fail 'solana-keygen is required.'
[[ $(anchor --version) == 'anchor-cli 1.2.2' ]] || fail 'Anchor CLI 1.2.2 is required.'

program_id=$(sed -n 's/^declare_id!("\([1-9A-HJ-NP-Za-km-z]*\)");$/\1/p' "$repo_dir/programs/ravf-lending/src/lib.rs")
[[ $program_id =~ ^[1-9A-HJ-NP-Za-km-z]{32,44}$ ]] || fail 'Could not determine a single program ID from lib.rs.'
configured_id=$(sed -n 's/^ravf_lending = "\([1-9A-HJ-NP-Za-km-z]*\)"$/\1/p' "$repo_dir/Anchor.toml")
[[ $configured_id == "$program_id" ]] || fail 'The Devnet program ID in Anchor.toml does not match declare_id! in lib.rs.'

program_signer=${SOLANA_DEVNET_PROGRAM_KEYPAIR:-}
program_args=(--program-id "$program_id")
if [[ -n $program_signer ]]; then
  [[ -f $program_signer && -r $program_signer ]] || fail 'The devnet program keypair file is unavailable.'
  signer_id=$(solana-keygen pubkey "$program_signer" 2>/dev/null) || fail 'The devnet program keypair file is invalid.'
  [[ $signer_id == "$program_id" ]] || fail 'The devnet program keypair does not match declare_id! in lib.rs.'
  program_args=(--program-keypair "$program_signer")
fi

temp_dir=''
cleanup() {
  if [[ -n $temp_dir ]]; then
    rm -rf -- "$temp_dir"
  fi
}
trap cleanup EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

temp_dir=$(mktemp -d -- "${TMPDIR:-/tmp}/.ravf-devnet.XXXXXXXX")
wallet_file=$temp_dir/wallet-keypair.json
buffer_file=$temp_dir/buffer-keypair.json

printf '%s\n' "$wallet_json" > "$wallet_file"
unset wallet_json
solana-keygen pubkey "$wallet_file" >/dev/null 2>&1 || fail 'SOLANA_DEVNET_KEYPAIR is not a valid Solana keypair.'
solana-keygen new --silent --no-bip39-passphrase --outfile "$buffer_file" >/dev/null 2>&1 ||
  fail 'Could not create a temporary deployment buffer signer.'

# Avoid Anchor loading a different workspace when called from another directory.
cd -- "$repo_dir"
anchor program deploy "$artifact" --provider.cluster "$cluster" --provider.wallet "$wallet_file" \
  --upgrade-authority "$wallet_file" --use-rpc --no-idl "${program_args[@]}" \
  -- --buffer "$buffer_file"
