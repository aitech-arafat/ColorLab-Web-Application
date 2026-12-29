# ColorLab Printers V2.0 — Phase 20: Update Provider Guide

## 1. Built-In Manual Provider
ColorLab Printers ships with one enabled built-in provider:
- `manual-zip-upload` (`Manual Signed ZIP Upload`) — validates and stages uploaded `.zip` packages for `core`, `module`, and `theme`.

No fake or placeholder remote URLs are pre-seeded.

## 2. Configuring a Remote HTTPS Repository
1. Add the exact hostname to `UPDATE_ALLOWED_REMOTE_HOSTS` in server `.env` (comma-separated, e.g., `releases.example.com`).
2. Add the publisher's Ed25519 SPKI public key via **Updates Manager → Update Settings → Trusted Publishers** (or `UPDATE_TRUSTED_PUBLIC_KEYS` in `.env`).
3. Register the provider via **Updates Manager → Update Settings → Update Providers** with:
   - `providerType: 'remote_repository'`
   - HTTPS `baseUrl` ending with `/index.json` (or base directory serving `index.json`)
   - Allowed target types (`core`, `module`, `theme`)
   - Associated `trustedPublisherIds`

## 3. Remote Fetch Protections
- HTTPS enforced in production.
- Host must match `UPDATE_ALLOWED_REMOTE_HOSTS`.
- DNS resolution checks block loopback (`127.0.0.0/8`, `::1`), RFC1918 private ranges, link-local, and cloud metadata IPs (`169.254.169.254`).
- Redirects are handled manually (`maxRedirects: 2`) and re-validated against host/IP policies.
- Strict timeout (`10s`), byte cap (`2 MB` for indexes), and allowed content types (`application/json`, `text/plain`).
