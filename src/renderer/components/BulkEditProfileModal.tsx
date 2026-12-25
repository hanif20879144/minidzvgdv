import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, X } from 'lucide-react';
import { formatDisplayName } from '../../shared/domain';
import type { AccountRecord, ApiResult } from '../../shared/types';

interface BulkEditProfileModalProps {
  open: boolean;
  accounts: AccountRecord[];
  onClose: () => void;
  onSubmit: (input: {
    accountIds: string[];
    firstName?: string;
    lastName?: string;
    bio?: string;
    delaySeconds: number;
  }) => Promise<ApiResult<unknown>>;
}

export function BulkEditProfileModal({
  open,
  accounts,
  onClose,
  onSubmit,
}: BulkEditProfileModalProps) {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [updateLastName, setUpdateLastName] = useState(false);
  const [bio, setBio] = useState('');
  const [updateBio, setUpdateBio] = useState(false);
  const [delaySeconds, setDelaySeconds] = useState(3);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const timer = window.setTimeout(() => {
      const single = accounts.length === 1 ? accounts[0] : null;
      setFirstName(single ? single.firstName : '');
      setLastName(single ? single.lastName : '');
      setUpdateLastName(Boolean(single));
      setBio('');
      setUpdateBio(false);
      setError(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [open, accounts]);

  if (!open) {
    return null;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const payload: {
      accountIds: string[];
      firstName?: string;
      lastName?: string;
      bio?: string;
      delaySeconds: number;
    } = {
      accountIds: accounts.map((a) => a.id),
      delaySeconds,
    };

    if (firstName.trim().length > 0) {
      payload.firstName = firstName.trim();
    }
    if (updateLastName) {
      payload.lastName = lastName.trim();
    }
    if (updateBio) {
      payload.bio = bio.trim();
    }

    if (
      payload.firstName === undefined &&
      payload.lastName === undefined &&
      payload.bio === undefined
    ) {
      setError('Fill in a first name, or enable Last name / Bio update.');
      return;
    }

    setSubmitting(true);
    setError(null);
    const res = await onSubmit(payload);
    setSubmitting(false);
    if (!res.ok) {
      setError(res.message);
      return;
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-edit-profile-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 text-slate-900 shadow-xl dark:border-slate-700 dark:bg-[#141A22] dark:text-slate-100">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="bulk-edit-profile-title" className="text-lg font-semibold">
              {accounts.length === 1
                ? `Edit profile: ${formatDisplayName(accounts[0]!.firstName, accounts[0]!.lastName)}`
                : `Bulk edit ${accounts.length} accounts`}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Only fields you enter or enable will be updated on Telegram.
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
              htmlFor="edit-first-name"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              First name (leave blank to keep unchanged)
            </label>
            <input
              id="edit-first-name"
              type="text"
              maxLength={64}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Unchanged"
              className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={updateLastName}
                onChange={(e) => setUpdateLastName(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#1D6FA5] focus:ring-[#1D6FA5]"
              />
              <span>Update last name (can be empty to clear)</span>
            </label>
            <input
              type="text"
              maxLength={64}
              disabled={!updateLastName}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Last name"
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-40 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>

          <div>
            <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={updateBio}
                onChange={(e) => setUpdateBio(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-[#1D6FA5] focus:ring-[#1D6FA5]"
              />
              <span>Update bio (max 140 chars)</span>
            </label>
            <textarea
              rows={3}
              maxLength={140}
              disabled={!updateBio}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              placeholder="Bio text"
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-40 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>

          {accounts.length > 1 && (
            <div className="flex items-center justify-between gap-4">
              <label
                htmlFor="profile-delay-input"
                className="text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Delay between accounts (seconds)
              </label>
              <input
                id="profile-delay-input"
                type="number"
                min={2}
                max={60}
                value={delaySeconds}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  setDelaySeconds(Number.isFinite(parsed) ? Math.max(2, Math.min(60, parsed)) : 3);
                }}
                className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-center font-mono text-sm tabular-nums text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
              />
            </div>
          )}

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
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-md bg-[#1D6FA5] px-4 py-2 text-sm font-medium text-white hover:bg-[#165A87] disabled:opacity-40"
            >
              <Pencil className="h-4 w-4" />
              <span>{submitting ? 'Saving…' : 'Apply changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
