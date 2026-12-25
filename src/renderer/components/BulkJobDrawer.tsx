import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  MinusCircle,
  StopCircle,
  X,
  XCircle,
} from 'lucide-react';
import type { BulkJobSnapshot } from '../../shared/types';

interface BulkJobDrawerProps {
  job: BulkJobSnapshot | null;
  onCancel: () => void;
  onDismiss: () => void;
}

export function BulkJobDrawer({ job, onCancel, onDismiss }: BulkJobDrawerProps) {
  const [expanded, setExpanded] = useState(true);

  if (!job) {
    return null;
  }

  const pct = job.total > 0 ? Math.min(100, Math.round((job.completed / job.total) * 100)) : 0;
  const isRunning = job.status === 'running';

  return (
    <div className="fixed bottom-4 right-4 z-40 w-full max-w-md overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#141A22]">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-[#26303D]">
        <div className="flex min-w-0 items-center gap-2.5">
          {isRunning ? (
            <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#1D6FA5]" />
          ) : job.status === 'rate_limited' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
          ) : job.failed > 0 ? (
            <XCircle className="h-4 w-4 shrink-0 text-red-500" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          )}
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {job.title}
            </div>
            <div className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {job.completed}/{job.total} · {job.succeeded} ok · {job.skipped} skipped · {job.failed} failed
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={expanded ? 'Collapse details' : 'Expand details'}
            className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {isRunning ? (
            <button
              type="button"
              onClick={onCancel}
              title="Stop after current item"
              className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 dark:border-red-900/60 dark:text-red-400 dark:hover:bg-red-950/40"
            >
              <StopCircle className="h-3.5 w-3.5" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss progress panel"
              className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="h-1 w-full bg-slate-100 dark:bg-[#0D1117]">
        <div
          className={`h-full transition-all duration-300 ${
            job.status === 'rate_limited'
              ? 'bg-amber-500'
              : job.status === 'cancelled'
                ? 'bg-slate-400'
                : 'bg-[#1D6FA5]'
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {job.status === 'rate_limited' && job.retryAfterSeconds !== null && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
          Stopped safely after Telegram FLOOD_WAIT ({job.retryAfterSeconds}s). Wait before retrying.
        </div>
      )}

      {expanded && (
        <div className="max-h-56 divide-y divide-slate-100 overflow-auto px-4 py-1 text-xs dark:divide-[#1F2937]">
          {job.items.map((item) => (
            <div key={item.key} className="flex items-start justify-between gap-3 py-2">
              <div className="flex min-w-0 items-start gap-2">
                {item.status === 'success' ? (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                ) : item.status === 'running' ? (
                  <Loader2 className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[#1D6FA5]" />
                ) : item.status === 'skipped' ? (
                  <MinusCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : item.status === 'rate_limited' ? (
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-500" />
                ) : item.status === 'error' ? (
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-500" />
                ) : (
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" />
                )}
                <div className="min-w-0">
                  <div className="truncate font-medium text-slate-800 dark:text-slate-200">
                    {item.accountName} · {item.targetLabel}
                  </div>
                  <div className="truncate text-slate-500 dark:text-slate-400">{item.message}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
