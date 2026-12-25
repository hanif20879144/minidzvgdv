import { RefreshCw, Plus } from 'lucide-react';
import type {
  AccountRecord,
  DashboardCounts,
  SyncProgressState,
} from '../../shared/types';
import { formatRelativeTimestamp } from '../lib/format';

interface DashboardPageProps {
  scope: 'selected' | 'all';
  onScopeChange: (scope: 'selected' | 'all') => void;
  counts: DashboardCounts;
  loading: boolean;
  error: string | null;
  selectedAccount: AccountRecord | null;
  syncProgress: SyncProgressState | null;
  isOnline: boolean;
  canSync: boolean;
  canAddAccount: boolean;
  onSync: () => void;
  onAddAccount: () => void;
}

export function DashboardPage({
  scope,
  onScopeChange,
  counts,
  loading,
  error,
  selectedAccount,
  syncProgress,
  isOnline,
  canSync,
  canAddAccount,
  onSync,
  onAddAccount,
}: DashboardPageProps) {
  const isOfflineView = !isOnline || selectedAccount?.status === 'offline' || syncProgress?.isOffline;

  const cards = [
    {
      label: 'Accounts',
      value: counts.accounts,
      note: scope === 'all' ? 'Saved Telegram sessions' : 'Selected session scope',
    },
    {
      label: 'Channels',
      value: counts.channels,
      note: 'Broadcast channels only (excluded from Groups)',
    },
    {
      label: 'Groups',
      value: counts.groups,
      note: `Basic (${counts.basicGroups.toLocaleString()}) + Supergroups (${counts.supergroups.toLocaleString()})`,
    },
    {
      label: 'Supergroups',
      value: counts.supergroups,
      note: 'Subset of Total Groups',
    },
    {
      label: 'Contacts',
      value: counts.contacts,
      note: scope === 'all' ? 'Unique Telegram users across accounts' : 'Synced contacts for this account',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1 dark:border-[#26303D] dark:bg-[#141A22]">
          <button
            type="button"
            onClick={() => onScopeChange('selected')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-sm font-medium transition-colors ${
              scope === 'selected'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2430] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            Selected account
          </button>
          <button
            type="button"
            onClick={() => onScopeChange('all')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-sm font-medium transition-colors ${
              scope === 'all'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2430] dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            All accounts
          </button>
        </div>

        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
          <span>
            Last synced:{' '}
            <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">
              {formatRelativeTimestamp(syncProgress?.lastSyncedAt ?? selectedAccount?.lastSyncedAt ?? null)}
            </span>
          </span>
          {isOfflineView && (
            <span className="font-medium text-amber-700 dark:text-amber-400">
              · Offline cached data
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      {syncProgress && syncProgress.phase !== 'idle' && syncProgress.phase !== 'done' && (
        <div className="rounded-md border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 dark:border-[#26303D] dark:bg-[#141A22] dark:text-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>{syncProgress.message}</span>
            {syncProgress.total !== null && (
              <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                {syncProgress.processed.toLocaleString()} / {syncProgress.total.toLocaleString()}
              </span>
            )}
          </div>
          {syncProgress.retryAfterSeconds !== null && (
            <div className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-400">
              Waiting {syncProgress.retryAfterSeconds}s due to Telegram rate limit (HTTP 429).
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-lg border border-slate-200 bg-white p-5 dark:border-[#26303D] dark:bg-[#141A22]"
          >
            <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
              {card.label}
            </div>
            {loading ? (
              <div className="mt-3 h-8 w-16 animate-pulse rounded bg-slate-200 dark:bg-slate-700" />
            ) : (
              <div className="mt-2 font-mono text-3xl font-semibold tracking-tight tabular-nums text-slate-900 dark:text-slate-100">
                {card.value.toLocaleString()}
              </div>
            )}
            <p className="mt-2 text-xs leading-snug text-slate-500 dark:text-slate-400">
              {card.note}
            </p>
          </div>
        ))}
      </div>

      {counts.accounts === 0 ? (
        <div className="rounded-lg border border-slate-200 bg-white p-10 text-center dark:border-[#26303D] dark:bg-[#141A22]">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            No Telegram accounts connected yet
          </h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
            Add your first account using a phone number or QR code to sync channels, basic groups, supergroups, and contacts into your local encrypted database.
          </p>
          <button
            type="button"
            disabled={!canAddAccount}
            onClick={onAddAccount}
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            <span>Add account</span>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-5 py-4 dark:border-[#26303D] dark:bg-[#141A22]">
          <div className="text-sm text-slate-600 dark:text-slate-300">
            Counting rules: <span className="font-medium text-slate-900 dark:text-slate-100">Total Groups</span> equals basic groups plus supergroups. Upgraded basic groups are skipped to prevent double-counting. In All accounts mode, each unique chat and contact ID is counted once.
          </div>
          <button
            type="button"
            disabled={!canSync}
            onClick={onSync}
            className="inline-flex shrink-0 items-center gap-2 rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-[#1C2430]"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Sync {scope === 'all' ? 'all' : 'account'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
