import { useState } from 'react';
import { LogOut, Plus, RefreshCw, RotateCcw } from 'lucide-react';
import { formatDisplayName } from '../../shared/domain';
import type { AccountRecord } from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatAccountStatusLabel, formatRelativeTimestamp } from '../lib/format';

interface AccountsPageProps {
  accounts: AccountRecord[];
  selectedAccountId: string | null;
  loading: boolean;
  canAddAccount: boolean;
  onAddAccount: () => void;
  onSelectAccount: (accountId: string) => void;
  onSyncAccount: (accountId: string) => void;
  onReconnectAccount: (accountId: string) => void;
  onLogoutAccount: (accountId: string) => void;
}

export function AccountsPage({
  accounts,
  selectedAccountId,
  loading,
  canAddAccount,
  onAddAccount,
  onSelectAccount,
  onSyncAccount,
  onReconnectAccount,
  onLogoutAccount,
}: AccountsPageProps) {
  const [logoutTarget, setLogoutTarget] = useState<AccountRecord | null>(null);

  const selected = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null;

  if (loading) {
    return (
      <div className="space-y-3">
        {[1, 2, 3].map((row) => (
          <div
            key={row}
            className="h-16 animate-pulse rounded-lg border border-slate-200 bg-white dark:border-[#26303D] dark:bg-[#141A22]"
          />
        ))}
      </div>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-10 text-center dark:border-[#26303D] dark:bg-[#141A22]">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          No accounts saved
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
          Each Telegram account gets its own encrypted session folder and SQLite key stored locally on this machine.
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
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-3 lg:col-span-7">
        {accounts.map((account) => {
          const name = formatDisplayName(account.firstName, account.lastName);
          const isSelected = account.id === selected?.id;
          return (
            <div
              key={account.id}
              onClick={() => onSelectAccount(account.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectAccount(account.id);
                }
              }}
              className={`flex items-center justify-between gap-4 rounded-lg border p-4 transition-colors cursor-pointer ${
                isSelected
                  ? 'border-[#1D6FA5] bg-white dark:border-[#3B92CC] dark:bg-[#141A22]'
                  : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#26303D] dark:bg-[#141A22] dark:hover:bg-[#1C2430]'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar name={name} src={account.photoUrl} size="md" />
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {name}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">ID {account.telegramId}</span>
                    {account.username && <span>· @{account.username}</span>}
                    <span>· {formatAccountStatusLabel(account.status)}</span>
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  title="Sync account"
                  aria-label={`Sync ${name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSyncAccount(account.id);
                  }}
                  className="rounded-md border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  title="Log out account"
                  aria-label={`Log out ${name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setLogoutTarget(account);
                  }}
                  className="rounded-md border border-slate-200 p-2 text-red-700 transition-colors hover:bg-red-50 dark:border-slate-700 dark:text-red-400 dark:hover:bg-red-950/40"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-[#26303D] dark:bg-[#141A22] lg:col-span-5">
          <div className="flex items-center gap-4">
            <Avatar
              name={formatDisplayName(selected.firstName, selected.lastName)}
              src={selected.photoUrl}
              size="lg"
            />
            <div className="min-w-0">
              <h2 className="truncate text-lg font-semibold text-slate-900 dark:text-slate-100">
                {formatDisplayName(selected.firstName, selected.lastName)}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {formatAccountStatusLabel(selected.status)}
              </p>
            </div>
          </div>

          <dl className="mt-6 divide-y divide-slate-200 text-sm dark:divide-[#26303D]">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Telegram ID</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {selected.telegramId}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Username</dt>
              <dd className="text-slate-900 dark:text-slate-100">
                {selected.username ? `@${selected.username}` : 'Not set'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Phone</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {selected.phoneNumber ?? 'Not provided'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-slate-500 dark:text-slate-400">Last synced</dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formatRelativeTimestamp(selected.lastSyncedAt)}
              </dd>
            </div>
          </dl>

          {selected.lastError && (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              {selected.lastError}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => onReconnectAccount(selected.id)}
              className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Reconnect</span>
            </button>
            <button
              type="button"
              onClick={() => onSyncAccount(selected.id)}
              className="inline-flex items-center gap-2 rounded-md bg-[#1D6FA5] px-3 py-2 text-sm font-medium text-white hover:bg-[#165A87]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Sync now</span>
            </button>
            <button
              type="button"
              onClick={() => setLogoutTarget(selected)}
              className="inline-flex items-center gap-2 rounded-md border border-red-200 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <LogOut className="h-4 w-4" />
              <span>Log out</span>
            </button>
          </div>
        </div>
      )}

      <ConfirmModal
        open={logoutTarget !== null}
        title="Log out account?"
        description={
          logoutTarget
            ? `This calls Telegram logOut for ${formatDisplayName(logoutTarget.firstName, logoutTarget.lastName)}, waits for TDLib to close, and removes local session files and cached database rows for this account only.`
            : ''
        }
        confirmLabel="Log out and delete local data"
        danger
        onCancel={() => setLogoutTarget(null)}
        onConfirm={() => {
          if (logoutTarget) {
            const id = logoutTarget.id;
            setLogoutTarget(null);
            onLogoutAccount(id);
          }
        }}
      />
    </div>
  );
}
