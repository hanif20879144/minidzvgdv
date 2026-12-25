# Telegram Account Manager

A Windows x64 desktop application built with Electron, React, TypeScript (strict mode), Vite, TDLib (`tdl` + `prebuilt-tdlib`), and SQLite (`better-sqlite3`).

## What It Does
- Manages multiple Telegram accounts locally with isolated encrypted session folders per account.
- Encrypts your `api_id`, `api_hash`, and per-account TDLib database keys using Electron `safeStorage` (Windows DPAPI). Refuses to save credentials in plain text if OS encryption is unavailable.
- Handles all 13 TDLib `1.8.72` authorization states, including phone login, QR code login, 2FA password with hint, email verification, and session termination recovery.
- Syncs channels, basic groups, supergroups, and contacts accurately using main and archive chat lists (`loadChats` until error 404), skips upgraded basic groups to avoid double-counting, and displays `Not available` when member counts are unknown.
- Virtualizes Channels, Groups, and Contacts lists for smooth scrolling with 5,000+ rows.
- Supports Light and Dark themes saved locally in SQLite.

## Safety Scope
- No mass messaging, bulk invites, member scraping, auto-joining, or message content storage.
- No telemetry. Rotating logs automatically redact phone numbers, OTP codes, passwords, API hashes, and encryption keys.
- Never uses the Bot API or any third-party Telegram library in place of TDLib.

## Documentation
- [INSTALLATION.md](INSTALLATION.md) — Installing and running the Windows EXE (including SmartScreen warning notice).
- [TELEGRAM_SETUP.md](TELEGRAM_SETUP.md) — Obtaining `api_id` and `api_hash` from `my.telegram.org`.
- [BUILD_WINDOWS.md](BUILD_WINDOWS.md) — Local build steps and downloading the installer from GitHub Actions.
- [ARCHITECTURE.md](ARCHITECTURE.md) — Process isolation, security model, TDLib lifecycle, and SQLite schema.
- [PROGRESS.md](PROGRESS.md) — Engineering log, pinned versions, and verification status.

## Quick Verification Commands
```bash
npm run proof:tdlib
npm run lint
npm run typecheck
npm run test
npm run build:all
```
