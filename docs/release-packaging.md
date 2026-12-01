<div align="center">
  <img src="../apps/banking/public/ravfia-mark.png" alt="Ravfia telescope logo" width="64">
  <h1>Ravfia release packaging</h1>
  <p>Build and verify the treasury SDK and Devnet banking image.</p>
  <a href="../packages/treasury/package.json"><img alt="SDK: TypeScript and Effect" src="https://img.shields.io/badge/SDK-TypeScript%20%2B%20Effect-414532"></a>
  <a href="../Anchor.toml"><img alt="Network: Solana Devnet" src="https://img.shields.io/badge/network-Solana%20Devnet-414532"></a>
  <a href="../LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-414532"></a>
</div>

## Build locally

Run these commands from the repository root:

```sh
npm --prefix apps/banking ci
npm --prefix apps/banking run typecheck
npm --prefix apps/banking test
(cd packages/treasury && npm pack)
docker build -t kurtmorales-tech/ravfia-banking:0.1.0 apps/banking
docker run --rm -p 127.0.0.1:3000:3000 kurtmorales-tech/ravfia-banking:0.1.0
```

Inspect the npm tarball and install it in a separate consumer before publishing. It contains only the provider contracts, the server base class, declarations, license, and README. The private `@ravf/banking` app is not an npm release artifact.

Open [http://127.0.0.1:3000](http://127.0.0.1:3000) to check that the app and its static files load. The image runs as a non-root user and builds without copying local credentials or deployment keypairs. It is a Devnet app, not a custody or treasury backend.

## Publish after review

1. Merge the accessibility and packaging changes. Build both artifacts from the reviewed `main` commit. Check that the npm version and Docker tag match the planned GitHub tag.
2. Authenticate with publisher access to the npm `@ravf` scope and Docker Hub `kurtmorales-tech` namespace. Do not commit registry credentials or pass them to the Docker build.
3. Publish the inspected `.tgz` with `npm publish <tarball> --access public`. Push the tested image with `docker push kurtmorales-tech/ravfia-banking:0.1.0`.
4. Verify the remote npm version and Docker image digest. Create the GitHub release from the verified commit and state what each artifact contains. Do not describe a private or unpublished artifact as available.
