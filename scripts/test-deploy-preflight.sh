#!/usr/bin/env bash
set -euo pipefail

repo_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
scratch=$(mktemp -d)
trap 'rm -rf -- "$scratch"' EXIT
mkdir -p "$scratch/repo/scripts" "$scratch/repo/programs/ravf-lending/src" "$scratch/repo/target/deploy" "$scratch/bin"
cp "$repo_dir/scripts/deploy-devnet.sh" "$scratch/repo/scripts/"
cp "$repo_dir/programs/ravf-lending/src/lib.rs" "$scratch/repo/programs/ravf-lending/src/"
cp "$repo_dir/Anchor.toml" "$scratch/repo/"
printf 'test artifact\n' > "$scratch/repo/target/deploy/ravf_lending.so"

cat > "$scratch/bin/anchor" <<'EOF'
#!/usr/bin/env bash
if [[ ${1-} == --version ]]; then
  printf '%s\n' "${DEPLOY_TEST_ANCHOR_VERSION:-anchor-cli 1.2.2}"
else
  printf '%s\n' "$*" >> "$DEPLOY_TEST_CALLS"
fi
EOF
cat > "$scratch/bin/solana-keygen" <<'EOF'
#!/usr/bin/env bash
exit 0
EOF
chmod +x "$scratch/bin/anchor" "$scratch/bin/solana-keygen"
export PATH="$scratch/bin:$PATH" DEPLOY_TEST_CALLS="$scratch/calls"
export SOLANA_DEVNET_KEYPAIR='[1,2,3]'

"$scratch/repo/scripts/deploy-devnet.sh" > "$scratch/output" 2>&1
[[ $(wc -l < "$scratch/calls") -eq 1 ]]
grep -q -- '--provider.cluster devnet' "$scratch/calls"
! grep -qF -- '[1,2,3]' "$scratch/output" "$scratch/calls"

cp "$repo_dir/Anchor.toml" "$scratch/repo/Anchor.toml"
sed -i 's/^ravf_lending = .*/ravf_lending = "11111111111111111111111111111111"/' "$scratch/repo/Anchor.toml"
rm "$scratch/calls"
export SOLANA_DEVNET_KEYPAIR='[1,2,3]'
if "$scratch/repo/scripts/deploy-devnet.sh" > "$scratch/output" 2>&1; then
  printf 'Expected a mismatched program ID to be rejected.\n' >&2
  exit 1
fi
grep -q 'does not match declare_id!' "$scratch/output"
[[ ! -e $scratch/calls ]]

cp "$repo_dir/Anchor.toml" "$scratch/repo/Anchor.toml"
export SOLANA_DEVNET_KEYPAIR='[1,2,3]' DEPLOY_TEST_ANCHOR_VERSION='anchor-cli 9.9.9'
if "$scratch/repo/scripts/deploy-devnet.sh" > "$scratch/output" 2>&1; then
  printf 'Expected the wrong Anchor CLI version to be rejected.\n' >&2
  exit 1
fi
grep -q 'Anchor CLI 1.2.2 is required' "$scratch/output"
[[ ! -e $scratch/calls ]]
printf 'Deployment preflight checks passed.\n'
