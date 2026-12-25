# Installation Guide (Windows x64)

## System Requirements
- Windows 10 or Windows 11 (64-bit / x64).
- Internet connection for connecting to Telegram servers.
- Personal Telegram API credentials from `my.telegram.org` (see [TELEGRAM_SETUP.md](TELEGRAM_SETUP.md)).

## Installing the App
1. Download `Telegram-Account-Manager-Setup.exe` from the GitHub Actions workflow artifact (see [BUILD_WINDOWS.md](BUILD_WINDOWS.md)).
2. Double-click `Telegram-Account-Manager-Setup.exe`.
3. **Windows SmartScreen Warning (Unsigned Installer)**: Because this build is not code-signed with an EV certificate, Windows Defender SmartScreen may display *"Windows protected your PC"*. Click **More info**, verify the file came from your own GitHub repository run, and click **Run anyway**.
4. Choose your install directory (default is per-user under `%LOCALAPPDATA%`) and finish the wizard.
5. Launch **Telegram Account Manager** from the Desktop or Start Menu shortcut.

## Local Data Location
All encrypted credentials, per-account TDLib session folders, and the SQLite cache are stored inside the Electron `userData` folder (accessible from **Settings → Open data folder**).

## Manual Verification Checklist (Run on Installed EXE)
Real Telegram login cannot be automated inside CI. After installing, verify each item manually:
- [ ] Log in by phone verification code.
- [ ] Log in with a 2FA password account.
- [ ] Log in by scanning the QR code from another logged-in Telegram device.
- [ ] Add a second Telegram account and switch between both accounts.
- [ ] Restart the application and confirm both accounts stay logged in without a new code.
- [ ] Compare Channel, Group, Supergroup, and Contact counts against the official Telegram app.
- [ ] Log out one account and confirm the other account remains logged in and synced.
- [ ] Disconnect the internet to verify cached offline display, then reconnect and re-sync.
