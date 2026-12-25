# Telegram API Setup

Telegram Account Manager connects directly to Telegram through TDLib and requires your own `api_id` and `api_hash`.

## Getting Your Credentials
1. Open [https://my.telegram.org](https://my.telegram.org) in a browser.
2. Sign in with your Telegram phone number and enter the confirmation code sent to your Telegram app.
3. Select **API development tools**.
4. Fill in an app title and short name (for example, `Telegram Account Manager` and `tamdesktop`), choose **Desktop** as the platform, and submit.
5. Copy the numeric `api_id` and the 32-character hexadecimal `api_hash`.

## Entering Credentials in the App
1. Launch **Telegram Account Manager**.
2. On the first-run setup screen, enter your `api_id` and `api_hash`.
3. Click **Encrypt and continue**. The app validates both values and encrypts them with Electron `safeStorage` (Windows DPAPI).
4. You can replace your credentials later under **Settings → Telegram API credentials**.

## Security Rules
- Never paste your `api_id`, `api_hash`, phone number, login code, or 2FA password into chat, source code, commits, or GitHub Actions secrets.
- If `safeStorage` encryption is unavailable on your machine, the app stops and refuses to save credentials in plain text.
