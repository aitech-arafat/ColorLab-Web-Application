# ColorLab Printers V2.0 — Phase 20: Release Packaging Guide

## 1. CLI Packager (`scripts/release-packager.ts`)
Use the bundled release packager to generate keys, compute checksums, sign manifests with Ed25519, and produce distributable `.zip` + `.sha256` sidecar artifacts.

## 2. Generating an Ed25519 Key Pair
```bash
npx tsx scripts/release-packager.ts --keygen --out ./keys/release-key
```
Store the **private key** offline/in CI secrets only. Never commit private keys to the repository or upload them to cPanel. Register only the **public key** (`BEGIN PUBLIC KEY`) in Trusted Publishers.

## 3. Building a Signed Update Package
```bash
npx tsx scripts/release-packager.ts \
  --source ./reference-updates/reference-badge-extension-1.1.0 \
  --out ./dist-releases/reference-badge-extension-1.1.0.zip \
  --key ./keys/release-key.private.pem \
  --key-id key-2026-01
```
Output:
- `reference-badge-extension-1.1.0.zip` containing `release.json`, `checksums.json`, `signature.json`, and `payload/`
- `reference-badge-extension-1.1.0.zip.sha256` sidecar checksum file

## 4. Key Rotation & Revocation
To rotate keys, add the new key ID to Trusted Publishers while the old key remains active, sign new releases with the new key ID, then mark the old key `revoked` once all active releases have transitioned.
