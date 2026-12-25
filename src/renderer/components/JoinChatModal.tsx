import { useEffect, useState, type FormEvent } from 'react';
import { Check, Loader2, Search, Users, X } from 'lucide-react';
import { formatDisplayName } from '../../shared/domain';
import type { AccountRecord, ApiResult, JoinPreviewResult } from '../../shared/types';
import { Avatar } from './Avatar';

interface JoinChatModalProps {
  open: boolean;
  accounts: AccountRecord[];
  initialSelectedAccountIds: string[];
  onClose: () => void;
  onResolveTarget: (target: string, accountId?: string) => Promise<ApiResult<JoinPreviewResult>>;
  onStartJoin: (input: {
    target: string;
    accountIds: string[];
    delaySeconds: number;
  }) => Promise<ApiResult<unknown>>;
}

export function JoinChatModal({
  open,
  accounts,
  initialSelectedAccountIds,
  onClose,
  onResolveTarget,
  onStartJoin,
}: JoinChatModalProps) {
  const [target, setTarget] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [delaySeconds, setDelaySeconds] = useState(5);
  const [preview, setPreview] = useState<JoinPreviewResult | null>(null);
  const [resolving, setResolving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = window.setTimeout(() => {
      const readyIds = accounts.filter((a) => a.status === 'ready').map((a) => a.id);
      const validInitial = initialSelectedAccountIds.filter((id) =>
        accounts.some((a) => a.id === id),
      );
      setSelectedIds(validInitial.length > 0 ? validInitial : readyIds);
      setPreview(null);
      setError(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, accounts, initialSelectedAccountIds]);

  if (!open) {
    return null;
  }

  const readyAccounts = accounts.filter((a) => a.status === 'ready' || a.status === 'syncing');

  const toggleAccount = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const selectAllReady = () => {
    setSelectedIds(readyAccounts.map((a) => a.id));
  };

  const clearSelection = () => {
    setSelectedIds([]);
  };

  const handlePreview = async () => {
    if (!target.trim()) {
      setError('Enter a @username or Telegram invite link first.');
      return;
    }
    setResolving(true);
    setError(null);
    setPreview(null);
    const res = await onResolveTarget(target.trim(), selectedIds[0]);
    setResolving(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setPreview(res.data);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target.trim()) {
      setError('Enter a @username or Telegram invite link.');
      return;
    }
    if (selectedIds.length === 0) {
      setError('Select at least one connected account.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await onStartJoin({
      target: target.trim(),
      accountIds: selectedIds,
      delaySeconds,
    });
    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTarget('');
    setPreview(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-[#141A22] dark:text-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="join-modal-title" className="text-lg font-semibold">
              Join group or channel
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Enter one username or invite link, preview it, and pick which accounts should join sequentially. Stops automatically on Telegram FLOOD_WAIT.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="join-target-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Group / channel username or invite link
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="join-target-input"
                type="text"
                required
                placeholder="@examplegroup or https://t.me/+invite"
                value={target}
                onChange={(e) => {
                  setTarget(e.target.value);
                  setPreview(null);
                }}
                className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
              />
              <button
                type="button"
                disabled={resolving || readyAccounts.length === 0}
                onClick={() => void handlePreview()}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                {resolving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Search className="h-3.5 w-3.5" />
                )}
                <span>Preview</span>
              </button>
            </div>
          </div>

          {preview && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs dark:border-[#26303D] dark:bg-[#0D1117]">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {preview.title}
                  </div>
                  <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                    {preview.chatTypeLabel}
                    {preview.memberCount !== null &&
                      ` · ${preview.memberCount.toLocaleString()} members`}
                    {preview.createsJoinRequest && ' · Requires admin approval'}
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {preview.normalizedTarget}
                </span>
              </div>
              {preview.description && (
                <p className="mt-2 line-clamp-2 text-slate-600 dark:text-slate-300">
                  {preview.description}
                </p>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Select accounts ({selectedIds.length}/{readyAccounts.length} ready)
              </span>
              <div className="flex items-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={selectAllReady}
                  className="text-[#1D6FA5] hover:underline dark:text-[#4FA8E0]"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={clearSelection}
                  className="text-slate-500 hover:underline dark:text-slate-400"
                >
                  Clear
                </button>
              </div>
            </div>

            {readyAccounts.length === 0 ? (
              <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                No connected accounts available. Add and connect an account first.
              </div>
            ) : (
              <div className="mt-2 max-h-44 divide-y divide-slate-100 overflow-auto rounded-md border border-slate-200 dark:divide-[#1F2937] dark:border-[#26303D]">
                {readyAccounts.map((acc) => {
                  const name = formatDisplayName(acc.firstName, acc.lastName);
                  const checked = selectedIds.includes(acc.id);
                  return (
                    <label
                      key={acc.id}
                      className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm hover:bg-slate-50 dark:hover:bg-[#1C2430]"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleAccount(acc.id)}
                          className="h-4 w-4 rounded border-slate-300 text-[#1D6FA5] focus:ring-[#1D6FA5]"
                        />
                        <Avatar name={name} src={acc.photoUrl} size="sm" />
                        <div className="min-w-0">
                          <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                            {name}
                            {acc.label && (
                              <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                                ({acc.label})
                              </span>
                            )}
                          </div>
                          <div className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                            {acc.username ? `@${acc.username}` : `ID ${acc.telegramId}`}
                          </div>
                        </div>
                      </div>
                      {checked && <Check className="h-4 w-4 shrink-0 text-[#1D6FA5]" />}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4">
            <label
              htmlFor="join-delay-input"
              className="text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Delay between accounts (seconds)
            </label>
            <input
              id="join-delay-input"
              type="number"
              min={3}
              max={60}
              value={delaySeconds}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                setDelaySeconds(Number.isFinite(parsed) ? Math.max(3, Math.min(60, parsed)) : 5);
              }}
              className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono text-sm tabular-nums text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || selectedIds.length === 0 || readyAccounts.length === 0}
              className="inline-flex items-center gap-2 rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white hover:bg-[#165A87] disabled:opacity-40"
            >
              <Users className="h-4 w-4" />
              <span>
                {submitting
                  ? 'Starting…'
                  : `Join with ${selectedIds.length} account${selectedIds.length === 1 ? '' : 's'}`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
