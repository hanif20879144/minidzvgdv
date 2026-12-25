import { useState } from 'react';

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  requirePhrase?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  danger = false,
  requirePhrase,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const [phrase, setPhrase] = useState('');

  if (!open) {
    return null;
  }

  const phraseOk = !requirePhrase || phrase.trim() === requirePhrase;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-6 text-slate-900 shadow-lg dark:border-slate-700 dark:bg-[#141A22] dark:text-slate-100">
        <h2 id="confirm-modal-title" className="text-lg font-semibold">
          {title}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {description}
        </p>

        {requirePhrase && (
          <div className="mt-4">
            <label
              htmlFor="confirm-phrase-input"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Type <span className="font-mono font-semibold">{requirePhrase}</span> to confirm
            </label>
            <input
              id="confirm-phrase-input"
              type="text"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              autoComplete="off"
              className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
            />
          </div>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPhrase('');
              onCancel();
            }}
            className="whitespace-nowrap rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy || !phraseOk}
            onClick={() => {
              setPhrase('');
              onConfirm();
            }}
            className={`whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium text-white transition-colors disabled:opacity-50 ${
              danger
                ? 'bg-red-700 hover:bg-red-800 dark:bg-red-700 dark:hover:bg-red-600'
                : 'bg-[#1D6FA5] hover:bg-[#165A87]'
            }`}
          >
            {busy ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
