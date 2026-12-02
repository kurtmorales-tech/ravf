# Contributing to Ravfina

Use [GitHub Issues](https://github.com/kurtmorales-tech/ravf/issues) for bugs and feature requests. For substantial changes, open an issue first so maintainers can discuss the expected behavior with you. Report vulnerabilities through the [security policy](SECURITY.md).

Branch from `main`, keep the change focused, and open a pull request describing why it is needed and how you verified it. For changes to the lending program, call out effects on account layouts, instruction arguments, or existing loans. Keep wallet keypairs, environment files, build output, and private transaction details out of commits and reports.

Run the checks that apply to your change.

```sh
cargo check --workspace --locked
cargo test --workspace --locked
bash -n scripts/deploy-devnet.sh
```

For banking app changes, run the following from the repository root using Node.js 22.12 or newer.

```sh
npm --prefix apps/banking ci
npm --prefix apps/banking run typecheck
npm --prefix apps/banking test
npm --prefix apps/banking run build
```

See the [README](README.md) for toolchain and devnet deployment details. Follow the [code of conduct](CODE_OF_CONDUCT.md) when contributing.
