import { useEffect, useState } from 'react';
import {
  LogOut,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  UserPlus,
} from 'lucide-react';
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
  electronConnected: boolean;
  onAddAccount: () => void;
  onSelectAccount: (accountId: string) => void;
  onSyncAccount: (accountId: string) => void;
  onReconnectAccount: (accountId: string) => void;
  onLogoutAccount: (accountId: string) => void;
  onOpenJoinModal: (accountIds: string[]) => void;
  onOpenEditProfileModal: (accountIds: string[]) => void;
  onBulkSyncAccounts: (accountIds: string[]) => void;
  onBulkReconnectAccounts: (accountIds: string[]) => void;
  onUpdateAccountMeta: (accountId: string, label: string | null, notes: string | null) => void;
}

export function AccountsPage({
  accounts,
  selectedAccountId,
  loading,
  canAddAccount,
  electronConnected,
  onAddAccount,
  onSelectAccount,
  onSyncAccount,
  onReconnectAccount,
  onLogoutAccount,
  onOpenJoinModal,
  onOpenEditProfileModal,
  onBulkSyncAccounts,
  onBulkReconnectAccounts,
  onUpdateAccountMeta,
}: AccountsPageProps) {
  const [logoutTarget, setLogoutTarget] = useState<AccountRecord | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const [labelDraft, setLabelDraft] = useState('');
  const [notesDraft, setNotesDraft] = useState('');
  const [metaSavedNotice, setMetaSavedNotice] = useState(false);

  const selected = accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLabelDraft(selected?.label ?? '');
      setNotesDraft(selected?.notes ?? '');
      setMetaSavedNotice(false);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selected?.id, selected?.label, selected?.notes]);

  const checkedList = accounts.filter((a) => checkedIds.has(a.id)).map((a) => a.id);
  const allChecked = accounts.length > 0 && checkedList.length === accounts.length;

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (allChecked) {
      setCheckedIds(new Set());
      return;
    }
    setCheckedIds(new Set(accounts.map((a) => a.id)));
  };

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
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-4 py-2.5 dark:border-[#26303D] dark:bg-[#141A22]">
        <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={allChecked}
            onChange={toggleAll}
            className="h-4 w-4 rounded border-slate-300 text-[#1D6FA5] focus:ring-[#1D6FA5]"
          />
          <span>
            {checkedList.length > 0
              ? `${checkedList.length} of ${accounts.length} selected`
              : `Select accounts for bulk actions (${accounts.length})`}
          </span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!electronConnected || checkedList.length === 0}
            onClick={() => onOpenJoinModal(checkedList)}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1D6FA5] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#165A87] disabled:opacity-40"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Join chat</span>
          </button>
          <button
            type="button"
            disabled={!electronConnected || checkedList.length === 0}
            onClick={() => onOpenEditProfileModal(checkedList)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit profile</span>
          </button>
          <button
            type="button"
            disabled={!electronConnected || checkedList.length === 0}
            onClick={() => onBulkSyncAccounts(checkedList)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Sync</span>
          </button>
          <button
            type="button"
            disabled={!electronConnected || checkedList.length === 0}
            onClick={() => onBulkReconnectAccounts(checkedList)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reconnect</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-7">
          {accounts.map((account) => {
            const name = formatDisplayName(account.firstName, account.lastName);
            const isSelected = account.id === selected?.id;
            const isChecked = checkedIds.has(account.id);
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
                className={`flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-4 transition-colors ${
                  isSelected
                    ? 'border-[#1D6FA5] bg-white dark:border-[#3B92CC] dark:bg-[#141A22]'
                    : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#26303D] dark:bg-[#141A22] dark:hover:bg-[#1C2430]'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <input
                    type="checkbox"
                    aria-label={`Select ${name}`}
                    checked={isChecked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleCheck(account.id)}
                    className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#1D6FA5] focus:ring-[#1D6FA5]"
                  />
                  <Avatar name={name} src={account.photoUrl} size="md" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      <span className="truncate">{name}</span>
                      {account.label && (
                        <span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:text-slate-300">
                          {account.label}
                        </span>
                      )}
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
                    title="Edit profile"
                    aria-label={`Edit ${name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenEditProfileModal([account.id]);
                    }}
                    className="rounded-md border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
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

            <dl className="mt-5 divide-y divide-slate-200 text-sm dark:divide-[#26303D]">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Telegram ID</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {selected.telegramId}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Username</dt>
                <dd className="text-slate-900 dark:text-slate-100">
                  {selected.username ? `@${selected.username}` : 'Not set'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Phone</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {selected.phoneNumber ?? 'Not provided'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">Last synced</dt>
                <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {formatRelativeTimestamp(selected.lastSyncedAt)}
                </dd>
              </div>
            </dl>

            <div className="mt-5 space-y-3 border-t border-slate-200 pt-4 dark:border-[#26303D]">
              <div>
                <label
                  htmlFor="acc-label-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Local label (saved on this PC only)
                </label>
                <input
                  id="acc-label-input"
                  type="text"
                  maxLength={40}
                  disabled={!electronConnected}
                  placeholder="e.g. Main, Work, Shop"
                  value={labelDraft}
                  onChange={(e) => {
                    setLabelDraft(e.target.value);
                    setMetaSavedNotice(false);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-50 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>
              <div>
                <label
                  htmlFor="acc-notes-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Local notes
                </label>
                <textarea
                  id="acc-notes-input"
                  rows={2}
                  maxLength={500}
                  disabled={!electronConnected}
                  placeholder="Optional reminder about this account…"
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setMetaSavedNotice(false);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-50 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
                />
              </div>
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  disabled={!electronConnected}
                  onClick={() => {
                    onUpdateAccountMeta(
                      selected.id,
                      labelDraft.trim() || null,
                      notesDraft.trim() || null,
                    );
                    setMetaSavedNotice(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save label & note</span>
                </button>
                {metaSavedNotice && (
                  <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                    Saved locally
                  </span>
                )}
              </div>
            </div>

            {selected.lastError && (
              <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                {selected.lastError}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onOpenJoinModal([selected.id])}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Join chat</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenEditProfileModal([selected.id])}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit profile</span>
              </button>
              <button
                type="button"
                onClick={() => onReconnectAccount(selected.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reconnect</span>
              </button>
              <button
                type="button"
                onClick={() => onSyncAccount(selected.id)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#1D6FA5] px-3 py-2 text-xs font-medium text-white hover:bg-[#165A87]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync now</span>
              </button>
              <button
                type="button"
                onClick={() => setLogoutTarget(selected)}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-200 px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Log out</span>
              </button>
            </div>
          </div>
        )}
      </div>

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
