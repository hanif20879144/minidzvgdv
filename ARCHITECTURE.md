# Architecture Overview

## Process Model
- **Main process (`src/main/`)**: Single-instance lock, Electron `safeStorage` credential vault, rotating redacted logger (`electron-log`), restricted `tgfile://` custom protocol, strict CSP response header, IPC registration, TDLib lifecycle, and SQLite database ownership.
- **Preload (`src/preload/index.ts`)**: Exposes a small typed API on `window.telegramManager` via `contextBridge`. Never exposes raw `ipcRenderer`.
- **Renderer (`src/renderer/`)**: React 19 + TypeScript + Tailwind CSS v4. Runs with `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`. Never accesses API hashes, DB encryption keys, or filesystem session paths.
- **Shared (`src/shared/`)**: Domain types, Zod IPC validation schemas, and pure business rules (TDLib 1.8.72 auth state descriptors, chat classification, upgrade deduplication, dashboard counts, 429 rate-limit parser, log redaction).

## TDLib Integration (`src/telegram/`)
- Uses `tdl@8.1.0` + `prebuilt-tdlib@0.1008072.0` (`@prebuilt-tdlib/types@0.1008072.0`, TDLib `1.8.72`).
- `loader.ts` rewrites `app.asar` paths to `app.asar.unpacked` when `app.isPackaged === true`, matching `asarUnpack` rules in `electron-builder.yml`.
- Update listeners are attached before sending `setTdlibParameters` so no TDLib update is lost.
- Every account owns an isolated directory (`userData/accounts/<id>/db`, `files`, and `safeStorage`-encrypted `dbkey.enc`).
- `sync.ts` loads both `chatListMain` and `chatListArchive` by repeating `loadChats` until error `404`.
  - Channel: `chatTypeSupergroup` with `is_channel === true`.
  - Supergroup: `chatTypeSupergroup` with `is_channel === false`.
  - Basic group: `chatTypeBasicGroup` (skipped when `upgraded_to_supergroup_id > 0`).
  - Only chats where current user status is `owner`, `admin`, `member`, or `restricted` with `is_member === true` are stored.
  - Member counts of `0` or unknown are stored as `NULL` and displayed as `Not available`. Full info is fetched lazily via a throttled queue.
  - Rate limits (`429` / `FLOOD_WAIT`) pause and report the exact wait duration. Network errors retry with backoff. Invalid codes/passwords are never retried automatically.

## Database (`src/database/index.ts`)
- `better-sqlite3@13.2.0` (SQLite `3.54.1`) with `foreign_keys = ON`, `journal_mode = WAL`, prepared statements, and transactions for bulk updates.
- Tables: `schema_version`, `accounts`, `chats`, `contacts`, `settings`.
- `chats` and `contacts` use composite primary key `(account_id, telegram_id)` with `ON DELETE CASCADE` foreign keys.
- All 64-bit Telegram identifiers are stored as `TEXT`.
- Never stores OTP codes, 2FA passwords, API hashes, database encryption keys, or message content.

## Custom Media Protocol (`src/main/protocol.ts`)
- Registers privileged `tgfile://` scheme restricted strictly to image files inside `userData/accounts/` with `path.resolve` and `fs.realpathSync` prefix verification plus extension allowlist.
