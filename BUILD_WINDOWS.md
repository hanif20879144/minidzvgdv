# Building Windows Installer (`Telegram-Account-Manager-Setup.exe`)

## Recommended Method: GitHub Actions (Windows x64)
1. Push this repository to GitHub (branch `main`).
2. Ensure `package-lock.json` is committed in the repository root.
   - If not yet generated locally, run `npm install --package-lock-only` and commit the resulting `package-lock.json`.
3. Open the **Actions** tab in your GitHub repository.
4. Select **Build Windows Installer** (`.github/workflows/build-windows.yml`).
5. Trigger it automatically by pushing to `main`, or click **Run workflow** manually.
6. The pinned `windows-2022` runner executes:
   - `npm ci` (pinned Node.js `22.14.0`)
   - `npm run rebuild:native` (rebuilds `better-sqlite3` for Electron's ABI)
   - `npm run proof:tdlib` (verifies `tdjson.dll` resolves and reaches `authorizationStateWaitTdlibParameters`)
   - `npm run lint`
   - `npm run typecheck`
   - `npm run test`
   - `npm run build:all`
   - `npx electron-builder --win nsis --x64 --publish never`
   - Uploads `release/Telegram-Account-Manager-Setup.exe` as artifact `Telegram-Account-Manager-Setup-win-x64`
   - Publishes `Telegram-Account-Manager-Setup.exe` directly to **GitHub Releases** as the latest release (on `main` pushes, `v*` tags, or manual runs; skipped on pull requests)
7. Open the repository's **Releases** page (or the completed workflow **Artifacts** section) and download **`Telegram-Account-Manager-Setup.exe`**.

## Size Optimization Notes
`electron-builder.yml` uses `compression: maximum`, limits Chromium locales to `en-US`, and excludes packages already bundled by Vite (`lucide-react`, `react`, `react-dom`, `@tanstack/react-virtual`, `qrcode`), TypeScript declarations, C++ sources, and non-Windows native prebuilds. The remaining size comes primarily from Electron (Chromium + Node.js runtime) and TDLib (`tdjson.dll`).

## Building Locally on Windows x64
```powershell
npm ci
npm run rebuild:native
npm run proof:tdlib
npm run lint
npm run typecheck
npm run test
npm run dist:win
```
The installer is written to `release\Telegram-Account-Manager-Setup.exe`.

## Unsigned Installer Notice
`signAndEditExecutable: false` is configured in `electron-builder.yml` because no code-signing certificate is bundled. Windows SmartScreen will show an unknown-publisher warning on first launch until you sign the executable with your own certificate.
