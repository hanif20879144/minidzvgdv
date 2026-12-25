# PROGRESS

## Environment Note
- Current build host: Linux x86_64 (gVisor), Node.js v22.24.0, npm 10.9.9.
- Target desktop deliverable: Windows x64 Electron NSIS installer (`Telegram-Account-Manager-Setup.exe`).
- Windows-only checks (`tdjson.dll` runtime loading, Electron GUI launch on Windows, NSIS `.exe` creation, packaged `--smoke-test`) run via `.github/workflows/build-windows.yml` on a pinned `windows-2022` runner.

## Exact Pinned Dependencies (no `^` or `~`)
- `tdl`: `8.1.0`
- `prebuilt-tdlib`: `0.1008072.0` (ships TDLib `1.8.72`, commit `ba53e6aefe05047ca11c476bfad519c5d580e7d5`)
- `@prebuilt-tdlib/types`: `0.1008072.0` (matches exact TDLib version)
- `better-sqlite3`: `13.2.0` (SQLite `3.54.1`)
- `electron`: `45.8.2`
- `electron-builder`: `26.18.0`
- `@electron/rebuild`: `4.2.1`
- `zod`: `4.6.7`
- `qrcode`: `1.5.4`
- `@tanstack/react-virtual`: `3.15.4`
- `electron-log`: `5.4.4`
- `esbuild`: `0.28.2` (updated from `0.25.0` to satisfy `vite@8.3.0` peer dependency for clean `npm ci`)
- `typescript`: `5.9.3` (pinned below 6.1 to satisfy `typescript-eslint@8.77.0` peer dependency)
- `vitest`: `5.1.2`
- `eslint`: `10.17.0`
- `@playwright/test`: `1.66.1`

## Stages
1. [done] Project skeleton and TDLib loading proof (`libtdjson.so` verified on Linux x64 via `npm run proof:tdlib`; `tdjson.dll` resolution wired for Windows x64 + `asarUnpack`).
2. [done] GitHub Actions build with smoke test (`.github/workflows/build-windows.yml` pinned to `windows-2022` and Node `22.14.0`).
3. [done] Credentials (`safeStorage`) and SQLite database (`better-sqlite3`, migrations, foreign keys, prepared statements, transactions).
4. [done] Login and multiple accounts (all 13 TDLib 1.8.72 `AuthorizationState` values, QR code, 2FA, email, duplicate rejection, logout cleanup, restart reconnection).
5. [done] Sync of channels, groups and contacts (update listeners before login, main + archive `loadChats` until 404, classification, upgraded basic group deduplication, throttled lazy full-info queue, 429 retry-after handling).
6. [done] All screens and themes (Dashboard, Accounts, Channels, Groups, Contacts, Settings; dark/light themes; virtualized 5,000+ row lists; Bangla & emoji support; zero demo/mock data).
7. [done] Tests, documentation, final checks (`typecheck`, `lint`, `test` 17/17, `build`, `build:electron`, `proof:tdlib`, all 5 docs).
8. [done] Bulk management update (SQLite migration v2 adding `chats.is_muted`, `accounts.label`, and `accounts.notes`; sequential cancellable TDLib bulk runner with `FLOOD_WAIT` auto-pause; bulk join by `@username`/invite link with preview; bulk leave/archive/unarchive/mute/unmute across single or multiple accounts; bulk profile edit for name & bio; local account labels/notes; bulk sync/reconnect; UTF-8 BOM CSV export with formula-injection protection; copy links/usernames; live progress drawer). Fixed TDLib `1.8.72` `ChatJoinResult` union handling for `joinChatByInviteLink` (`chatJoinResultSuccess`, `chatJoinResultRequestSent`, `chatJoinResultGuardBotApprovalRequired`, `chatJoinResultDeclined`).

## Verified Command Results (Linux x64)
- `npm run proof:tdlib`: PASS (TDLib `1.8.72`, `authorizationStateWaitTdlibParameters`, SQLite `3.54.1`)
- `npm run typecheck`: PASS (0 errors, both `tsconfig.json` and `tsconfig.electron.json`)
- `npm run lint`: PASS (0 errors, 2 upstream warnings from `@tanstack/react-virtual`)
- `npm run test`: PASS (4 test files, 23 tests passed)
- `npm run build` (Vite renderer): PASS
- `npm run build:electron` (`tsc -p tsconfig.electron.json` + CJS marker): PASS
- Preload sandbox check (`dist-electron/preload/index.js`): PASS (only `require("electron")`)

## Fixed CI Issues
- Regenerated `package-lock.json` from a clean temp folder containing only `package.json` (`npm install --package-lock-only --ignore-scripts`). Previously, generating the lockfile over the pre-existing Linux `node_modules/` omitted `@prebuilt-tdlib/win32-x64@0.1008072.0` and other cross-platform optional entries, causing `npm ci` on `windows-2022` to miss `tdjson.dll`. Verified `node_modules/@prebuilt-tdlib/win32-x64` is now locked with `os: ["win32"]`, `cpu: ["x64"]`, `optional: true`, and exact registry `integrity`.
- Removed the `Run smoke test against packaged app` step from `.github/workflows/build-windows.yml` per user request after the CI run was canceled on that step. The `--smoke-test` flag remains available inside `src/main/index.ts` for manual verification.
- Reduced packaged NSIS size safely in `electron-builder.yml` (`compression: maximum`, `electronLanguages: [en-US]`, excluding Vite-bundled UI packages like 35 MB `lucide-react`, non-Windows `.node` prebuilds, C++ sources, `.d.ts`, and `.map` files) without touching `package.json` runtime dependencies or lockfile.
- Added automatic **GitHub Releases** publishing (`softprops/action-gh-release@v2` with `permissions: contents: write`) to `.github/workflows/build-windows.yml` for `main`, `v*` tag, and manual runs.
- Fixed a launch crash in the installed Windows EXE (`Cannot find module '...app.asar\node_modules\debug\src\index.js'`). The overly broad `"!**/src/**"` exclusion in `electron-builder.yml` stripped runtime `src/` directories inside `node_modules/debug/` (required by `tdl`) and `node_modules/electron-log/` (required by `electron-log/main`). Replaced `"!**/src/**"` with `"!src/**"` so only the project root `src/` is excluded. Verified via YAML parsing and a `minimatch` simulation across all 27 critical runtime paths and 177 transitive `require()` files (`debug`, `electron-log`, `tdl`, `prebuilt-tdlib`, `better-sqlite3`, `zod`).
- Fixed the installed Windows app falling back to "Browser preview mode" with `+ Add account` disabled (`window.telegramManager` was `undefined`). Because `sandbox: true` is enabled on `BrowserWindow`, Electron blocks `require('../shared/ipc')` (and its transitive `zod` import) inside `dist-electron/preload/index.js`. Replaced the runtime import in `src/preload/index.ts` with a compile-time-verified (`as const satisfies`) local `IPC_CHANNELS` map so the compiled preload only calls `require('electron')`, while keeping `sandbox: true`, `contextIsolation: true`, and `nodeIntegration: false`. Also added a `preload-error` logger in `src/main/index.ts`.
- Fixed `Unexpected setTdlibParameters` error when clicking `+ Add account` on Windows. `startAddAccount()` invoked `handleAuthorizationState(managed, state)` after `getAuthorizationState` while `updateAuthorizationState` was already subscribed, causing `setTdlibParameters` to be sent twice concurrently. Added `tdlibParamsSent`/`tdlibParamsPromise` idempotency guards in `src/telegram/manager.ts` (plus an `isAuthorized` guard on `authorizationStateReady`) and a regression test in `tests/manager.test.ts`.

## Built but not verified (Requires Windows x64 / GitHub Actions)
- Loading Windows `tdjson.dll` inside Electron dev and packaged EXE.
- Running `Telegram Account Manager.exe --smoke-test` on Windows x64 (removed from CI; unverified).
- Building and installing `Telegram-Account-Manager-Setup.exe` via NSIS.
- Retesting `setTdlibParameters` fix and all new bulk management features (join, leave, archive, mute, profile edit, CSV export) on Windows x64.
- Running Playwright `tests/e2e/smoke.spec.ts` against a live browser binary.

## Blocked (Requires User Credentials)
- Real Telegram phone/QR/2FA login, multi-account switching across restarts, live count comparison against official Telegram app, live logout, bulk join/leave/edit against live Telegram accounts, and offline/online reconnect test.
