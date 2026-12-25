import { useEffect, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import { QrCode, X } from 'lucide-react';
import type { AuthFlowSnapshot } from '../../shared/types';

interface AuthFlowModalProps {
  flow: AuthFlowSnapshot | null;
  onSubmitPhone: (phoneNumber: string) => void;
  onRequestQr: () => void;
  onSubmitCode: (code: string) => void;
  onResendCode: () => void;
  onSubmitPassword: (password: string) => void;
  onSubmitEmail: (email: string) => void;
  onSubmitEmailCode: (code: string) => void;
  onCancel: () => void;
}

export function AuthFlowModal({
  flow,
  onSubmitPhone,
  onRequestQr,
  onSubmitCode,
  onResendCode,
  onSubmitPassword,
  onSubmitEmail,
  onSubmitEmailCode,
  onCancel,
}: AuthFlowModalProps) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [emailCode, setEmailCode] = useState('');
  const [qrState, setQrState] = useState<{ link: string; dataUrl: string } | null>(null);
  const [tickNow, setTickNow] = useState<number>(() => Date.now());
  const [codeTimerKey, setCodeTimerKey] = useState<{
    token: string;
    expiresAt: number;
  } | null>(null);

  const activeQrLink =
    flow && flow.state === 'authorizationStateWaitOtherDeviceConfirmation' ? flow.qrLink : null;

  useEffect(() => {
    if (!activeQrLink) {
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(activeQrLink, {
      margin: 2,
      width: 240,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrState({ link: activeQrLink, dataUrl: url });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrState(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeQrLink]);

  const activeCodeToken =
    flow && flow.state === 'authorizationStateWaitCode' && flow.codeTimeoutSeconds
      ? `${flow.pendingAccountId}:${flow.phoneNumberMasked ?? ''}:${flow.codeTimeoutSeconds}`
      : null;

  const currentExpiresAt =
    activeCodeToken && codeTimerKey?.token === activeCodeToken ? codeTimerKey.expiresAt : null;

  useEffect(() => {
    if (!activeCodeToken || !flow || !flow.codeTimeoutSeconds) {
      return;
    }
    const expiresAt = Date.now() + flow.codeTimeoutSeconds * 1000;
    const initTimer = window.setTimeout(() => {
      setCodeTimerKey({ token: activeCodeToken, expiresAt });
      setTickNow(Date.now());
    }, 0);
    const id = window.setInterval(() => {
      setTickNow(Date.now());
    }, 1000);
    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(id);
    };
  }, [activeCodeToken, flow]);

  const qrDataUrl = activeQrLink && qrState?.link === activeQrLink ? qrState.dataUrl : null;
  const countdown =
    currentExpiresAt !== null ? Math.max(0, Math.ceil((currentExpiresAt - tickNow) / 1000)) : 0;

  if (!flow) {
    return null;
  }

  const actionsDisabled =
    flow.busy ||
    flow.state === 'authorizationStateLoggingOut' ||
    flow.state === 'authorizationStateClosing';

  const handlePhoneSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitPhone(phone);
  };

  const handleCodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitCode(code);
    setCode('');
  };

  const handlePasswordSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitPassword(password);
    setPassword('');
  };

  const handleEmailSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitEmail(email);
  };

  const handleEmailCodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmitEmailCode(emailCode);
    setEmailCode('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-flow-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-[#141A22] dark:text-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="auth-flow-title" className="text-lg font-semibold">
              Add Telegram Account
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{flow.summary}</p>
          </div>
          {flow.canCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel login"
              className="rounded-md p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {flow.error && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            {flow.error}
            {flow.retryAfterSeconds !== null && (
              <span className="ml-1 font-mono tabular-nums">
                (Retry after {flow.retryAfterSeconds}s)
              </span>
            )}
          </div>
        )}

        <div className="mt-5">
          {flow.isUnknownState && (
            <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              Unsupported authorization state received from TDLib. Cancel and retry adding the account.
            </div>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitTdlibParameters' && (
            <div className="py-6 text-center text-sm text-slate-600 dark:text-slate-300">
              Setting up encrypted session folder…
            </div>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitPhoneNumber' && (
            <form onSubmit={handlePhoneSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="auth-phone-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Phone number
                </label>
                <input
                  id="auth-phone-input"
                  type="tel"
                  required
                  disabled={actionsDisabled}
                  placeholder="+8801712345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Include country code. Phone numbers are never written in full to logs.
                </p>
              </div>
              <button
                type="submit"
                disabled={actionsDisabled}
                className="w-full rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-50"
              >
                {flow.busy ? 'Sending code…' : 'Continue with phone'}
              </button>
              <div className="flex items-center gap-3 pt-1">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                <span className="text-xs text-slate-500 dark:text-slate-400">or</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
              </div>
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={onRequestQr}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800"
              >
                <QrCode className="h-4 w-4" />
                <span>Log in with QR code</span>
              </button>
            </form>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitOtherDeviceConfirmation' && (
            <div className="flex flex-col items-center space-y-4">
              {qrDataUrl ? (
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <img
                    src={qrDataUrl}
                    alt="Telegram login QR code"
                    className="h-56 w-56"
                  />
                </div>
              ) : (
                <div className="flex h-60 w-60 items-center justify-center rounded-lg border border-slate-200 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  Generating QR code…
                </div>
              )}
              <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                The QR code refreshes automatically when Telegram rotates the link.
              </p>
            </div>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitCode' && (
            <form onSubmit={handleCodeSubmit} className="space-y-4">
              {flow.phoneNumberMasked && (
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Code sent to <span className="font-mono">{flow.phoneNumberMasked}</span>
                </div>
              )}
              <div>
                <label
                  htmlFor="auth-code-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Verification code
                </label>
                <input
                  id="auth-code-input"
                  type="text"
                  inputMode="numeric"
                  required
                  autoComplete="one-time-code"
                  disabled={actionsDisabled}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-base tracking-widest text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={actionsDisabled}
                className="w-full rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-50"
              >
                {flow.busy ? 'Verifying…' : 'Verify code'}
              </button>
              {flow.canResendCode && (
                <button
                  type="button"
                  disabled={actionsDisabled || countdown > 0}
                  onClick={onResendCode}
                  className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  {countdown > 0 ? `Resend code (${countdown}s)` : 'Resend code'}
                </button>
              )}
            </form>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitPassword' && (
            <form onSubmit={handlePasswordSubmit} className="space-y-4">
              {flow.passwordHint && (
                <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-[#0D1117] dark:text-slate-300">
                  Password hint: <span className="font-medium">{flow.passwordHint}</span>
                </div>
              )}
              <div>
                <label
                  htmlFor="auth-password-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  2FA password
                </label>
                <input
                  id="auth-password-input"
                  type="password"
                  required
                  autoComplete="current-password"
                  disabled={actionsDisabled}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
                />
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Passwords are sent directly to TDLib and never saved in the database or logs.
                </p>
              </div>
              <button
                type="submit"
                disabled={actionsDisabled}
                className="w-full rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-50"
              >
                {flow.busy ? 'Checking password…' : 'Unlock account'}
              </button>
            </form>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitEmailAddress' && (
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="auth-email-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Email address
                </label>
                <input
                  id="auth-email-input"
                  type="email"
                  required
                  disabled={actionsDisabled}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={actionsDisabled}
                className="w-full rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-50"
              >
                {flow.busy ? 'Sending email code…' : 'Send verification email'}
              </button>
            </form>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitEmailCode' && (
            <form onSubmit={handleEmailCodeSubmit} className="space-y-4">
              {flow.emailPattern && (
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  Sent to <span className="font-mono">{flow.emailPattern}</span>
                </div>
              )}
              <div>
                <label
                  htmlFor="auth-email-code-input"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Email code
                </label>
                <input
                  id="auth-email-code-input"
                  type="text"
                  required
                  disabled={actionsDisabled}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-base text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>
              <button
                type="submit"
                disabled={actionsDisabled}
                className="w-full rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-50"
              >
                {flow.busy ? 'Verifying…' : 'Verify email code'}
              </button>
              <button
                type="button"
                disabled={actionsDisabled}
                onClick={onResendCode}
                className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Resend email code
              </button>
            </form>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitRegistration' && (
            <div className="space-y-4">
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                This phone number does not have a Telegram account. Registering new accounts is intentionally disabled in Telegram Account Manager.
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Close and remove temporary folder
              </button>
            </div>
          )}

          {!flow.isUnknownState && flow.state === 'authorizationStateWaitPremiumPurchase' && (
            <div className="space-y-4">
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                Telegram returned <span className="font-mono">authorizationStateWaitPremiumPurchase</span>. Complete sign-in in the official Telegram mobile app first, then add the account here.
                {flow.supportEmailAddress && (
                  <div className="mt-2 text-xs">Support: {flow.supportEmailAddress}</div>
                )}
              </div>
              <button
                type="button"
                onClick={onCancel}
                className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
            </div>
          )}

          {!flow.isUnknownState &&
            (flow.state === 'authorizationStateReady' ||
              flow.state === 'authorizationStateLoggingOut' ||
              flow.state === 'authorizationStateClosing' ||
              flow.state === 'authorizationStateClosed') && (
              <div className="space-y-4 text-center">
                <p className="py-2 text-sm text-slate-600 dark:text-slate-300">{flow.summary}</p>
                {flow.canCancel && (
                  <button
                    type="button"
                    onClick={onCancel}
                    className="w-full rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    Close
                  </button>
                )}
              </div>
            )}
        </div>
      </div>
    </div>
  );
}
