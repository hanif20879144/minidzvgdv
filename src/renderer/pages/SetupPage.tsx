import { useState, type FormEvent } from 'react';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { saveCredentialsSchema } from '../../shared/ipc';
import type { CredentialStatus } from '../../shared/types';

interface SetupPageProps {
  credentialStatus: CredentialStatus;
  electronConnected: boolean;
  busy: boolean;
  error: string | null;
  onSaveCredentials: (apiId: string, apiHash: string) => void;
}

export function SetupPage({
  credentialStatus,
  electronConnected,
  busy,
  error,
  onSaveCredentials,
}: SetupPageProps) {
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = saveCredentialsSchema.safeParse({ apiId, apiHash });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Invalid credentials format.');
      return;
    }
    setValidationError(null);
    onSaveCredentials(apiId.trim(), apiHash.trim());
    setApiHash('');
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col justify-center px-6 py-12">
      <div className="rounded-lg border border-slate-200 bg-white p-8 dark:border-[#26303D] dark:bg-[#141A22]">
        <div className="flex items-start gap-3">
          {credentialStatus.encryptionAvailable ? (
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#1D6FA5]" />
          ) : (
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" />
          )}
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              Configure Telegram API credentials
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Your API ID and API Hash stay on this computer and are encrypted with Windows credential storage before saving. Nothing is hardcoded or sent to any third-party service.
            </p>
          </div>
        </div>

        <ol className="mt-6 space-y-2 border-y border-slate-200 py-4 text-sm text-slate-700 dark:border-[#26303D] dark:text-slate-300">
          <li>1. Sign in at <span className="font-mono text-xs">my.telegram.org</span> using your Telegram phone number.</li>
          <li>2. Open API development tools and create a desktop application entry.</li>
          <li>3. Paste the numeric <span className="font-mono text-xs">api_id</span> and 32-character <span className="font-mono text-xs">api_hash</span> below.</li>
        </ol>

        {!electronConnected && (
          <div className="mt-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            Desktop runtime is not active in this browser view. You can test input validation here, but saving encrypted credentials and connecting to TDLib requires launching the installed Windows Electron app.
          </div>
        )}

        {electronConnected && !credentialStatus.encryptionAvailable && (
          <div className="mt-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            {credentialStatus.reason ??
              'OS secure encryption is unavailable. This application refuses to store credentials in plain text.'}
          </div>
        )}

        {(validationError || error) && (
          <div className="mt-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            {validationError ?? error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="setup-api-id"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              API ID
            </label>
            <input
              id="setup-api-id"
              type="text"
              inputMode="numeric"
              required
              autoComplete="off"
              disabled={!electronConnected || !credentialStatus.encryptionAvailable || busy}
              placeholder="12345678"
              value={apiId}
              onChange={(e) => setApiId(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-50 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>

          <div>
            <label
              htmlFor="setup-api-hash"
              className="block text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              API Hash
            </label>
            <input
              id="setup-api-hash"
              type="password"
              required
              autoComplete="off"
              disabled={!electronConnected || !credentialStatus.encryptionAvailable || busy}
              placeholder="32-character hexadecimal string"
              value={apiHash}
              onChange={(e) => setApiHash(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-50 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={!electronConnected || !credentialStatus.encryptionAvailable || busy}
            className="w-full rounded-md bg-[#1D6FA5] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-50"
          >
            {busy ? 'Encrypting and saving…' : 'Encrypt and continue'}
          </button>
        </form>
      </div>
    </div>
  );
}
