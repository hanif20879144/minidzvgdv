import { useState, type FormEvent } from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import { saveCredentialsSchema } from '../../shared/ipc';
import type { AppSettingsSnapshot, ThemeMode } from '../../shared/types';
import { ConfirmModal } from '../components/ConfirmModal';

interface SettingsPageProps {
  settings: AppSettingsSnapshot;
  electronConnected: boolean;
  onSetTheme: (theme: ThemeMode) => void;
  onSaveCredentials: (apiId: string, apiHash: string) => void;
  onOpenDataFolder: () => void;
  onDeleteAllData: () => void;
}

export function SettingsPage({
  settings,
  electronConnected,
  onSetTheme,
  onSaveCredentials,
  onOpenDataFolder,
  onDeleteAllData,
}: SettingsPageProps) {
  const [apiId, setApiId] = useState('');
  const [apiHash, setApiHash] = useState('');
  const [credError, setCredError] = useState<string | null>(null);
  const [credNotice, setCredNotice] = useState<string | null>(null);
  const [showWipeModal, setShowWipeModal] = useState(false);

  const handleCredSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = saveCredentialsSchema.safeParse({ apiId, apiHash });
    if (!parsed.success) {
      setCredError(parsed.error.issues[0]?.message ?? 'Invalid credential format.');
      setCredNotice(null);
      return;
    }
    setCredError(null);
    onSaveCredentials(apiId.trim(), apiHash.trim());
    setApiId('');
    setApiHash('');
    setCredNotice('Updated API credentials requested. Existing sessions remain intact.');
  };

  return (
    <div className="max-w-3xl space-y-6">
      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-[#26303D] dark:bg-[#141A22]">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Appearance
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Choose between dark and light theme. Preference is saved locally in SQLite.
        </p>
        <div className="mt-4 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1 dark:border-[#26303D] dark:bg-[#0D1117]">
          <button
            type="button"
            onClick={() => onSetTheme('light')}
            className={`whitespace-nowrap rounded px-4 py-1.5 text-sm font-medium transition-colors ${
              settings.theme === 'light'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2430] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Light
          </button>
          <button
            type="button"
            onClick={() => onSetTheme('dark')}
            className={`whitespace-nowrap rounded px-4 py-1.5 text-sm font-medium transition-colors ${
              settings.theme === 'dark'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2430] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Dark
          </button>
        </div>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-[#26303D] dark:bg-[#141A22]">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Telegram API credentials
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {settings.credentials.configured
            ? `Currently configured (${settings.credentials.apiIdMasked ?? 'hidden'}). Replace them below if needed.`
            : 'No encrypted API credentials stored yet.'}
        </p>

        {credError && (
          <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
            {credError}
          </div>
        )}
        {credNotice && (
          <div className="mt-4 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-[#0D1117] dark:text-slate-200">
            {credNotice}
          </div>
        )}

        <form onSubmit={handleCredSubmit} className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="settings-api-id"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              New API ID
            </label>
            <input
              id="settings-api-id"
              type="text"
              inputMode="numeric"
              required
              autoComplete="off"
              disabled={!electronConnected || !settings.credentials.encryptionAvailable}
              value={apiId}
              onChange={(e) => setApiId(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-50 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>
          <div>
            <label
              htmlFor="settings-api-hash"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              New API Hash
            </label>
            <input
              id="settings-api-hash"
              type="password"
              required
              autoComplete="off"
              disabled={!electronConnected || !settings.credentials.encryptionAvailable}
              value={apiHash}
              onChange={(e) => setApiHash(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-50 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={!electronConnected || !settings.credentials.encryptionAvailable}
              className="rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-50"
            >
              Save encrypted credentials
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6 dark:border-[#26303D] dark:bg-[#141A22]">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Local storage
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          All TDLib session folders, encryption keys, and cached SQLite records remain on this computer. No telemetry is collected.
        </p>

        <dl className="mt-4 divide-y divide-slate-200 text-sm dark:divide-[#26303D]">
          <div className="flex items-center justify-between py-2">
            <dt className="text-slate-500 dark:text-slate-400">App version</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {settings.version}
            </dd>
          </div>
          <div className="flex items-center justify-between py-2">
            <dt className="text-slate-500 dark:text-slate-400">TDLib version</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {settings.tdlibVersion}
            </dd>
          </div>
        </dl>

        <div className="mt-5 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!electronConnected}
            onClick={onOpenDataFolder}
            className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <FolderOpen className="h-4 w-4" />
            <span>Open data folder</span>
          </button>

          <button
            type="button"
            disabled={!electronConnected}
            onClick={() => setShowWipeModal(true)}
            className="inline-flex items-center gap-2 rounded-md border border-red-200 px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete all local data</span>
          </button>
        </div>
      </section>

      <ConfirmModal
        open={showWipeModal}
        title="Delete all local data?"
        description="This closes all TDLib sessions, deletes encrypted credentials, removes every local account folder, and wipes all cached accounts, channels, groups, and contacts from SQLite."
        confirmLabel="Delete everything"
        requirePhrase="DELETE ALL LOCAL DATA"
        danger
        onCancel={() => setShowWipeModal(false)}
        onConfirm={() => {
          setShowWipeModal(false);
          onDeleteAllData();
        }}
      />
    </div>
  );
}
