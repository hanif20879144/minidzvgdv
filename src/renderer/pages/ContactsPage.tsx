import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Copy, Download, Search } from 'lucide-react';
import { buildContactsCsv, formatDisplayName } from '../../shared/domain';
import type { AccountRecord, ContactRecord } from '../../shared/types';
import { Avatar } from '../components/Avatar';
import { formatRelativeTimestamp } from '../lib/format';

interface ContactsPageProps {
  contacts: ContactRecord[];
  accounts: AccountRecord[];
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  electronConnected: boolean;
  scope: 'selected' | 'all';
  onScopeChange: (scope: 'selected' | 'all') => void;
  onExportCsv: (defaultFilename: string, content: string) => void;
}

export function ContactsPage({
  contacts,
  accounts,
  loading,
  error,
  isOffline,
  electronConnected,
  scope,
  onScopeChange,
  onExportCsv,
}: ContactsPageProps) {
  const [query, setQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [copyNotice, setCopyNotice] = useState<string | null>(null);
  const parentRef = useRef<HTMLDivElement | null>(null);

  const accountNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const acc of accounts) {
      map.set(acc.id, formatDisplayName(acc.firstName, acc.lastName));
    }
    return map;
  }, [accounts]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return contacts;
    }
    return contacts.filter((c) => {
      const name = formatDisplayName(c.firstName, c.lastName, c.isDeleted).toLowerCase();
      const userMatch = c.username ? c.username.toLowerCase().includes(q) : false;
      const phoneMatch = c.phoneNumber ? c.phoneNumber.toLowerCase().includes(q) : false;
      const idMatch = c.telegramId.toLowerCase().includes(q);
      return name.includes(q) || userMatch || phoneMatch || idMatch;
    });
  }, [contacts, query]);

  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 12,
  });

  const selectedContact = useMemo(() => {
    if (!selectedKey) {
      return filtered[0] ?? null;
    }
    return (
      filtered.find((c) => `${c.accountId}:${c.telegramId}` === selectedKey) ??
      filtered[0] ??
      null
    );
  }, [filtered, selectedKey]);

  return (
    <div className="flex h-full min-h-0 flex-col space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search contacts by name, @username, phone, or ID…"
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1 dark:border-[#26303D] dark:bg-[#141A22]">
          <button
            type="button"
            onClick={() => onScopeChange('selected')}
            className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium ${
              scope === 'selected'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2430] dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Selected
          </button>
          <button
            type="button"
            onClick={() => onScopeChange('all')}
            className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium ${
              scope === 'all'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-[#1C2430] dark:text-slate-100'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All accounts
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums">
            Showing {filtered.length.toLocaleString()} of {contacts.length.toLocaleString()} contacts
          </span>
          {copyNotice && (
            <span className="font-medium text-[#1D6FA5] dark:text-[#4FA8E0]">{copyNotice}</span>
          )}
          {isOffline && (
            <span className="font-medium text-amber-700 dark:text-amber-400">Offline cached data</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={() => {
              const usernames = [...new Set(filtered.filter((c) => c.username).map((c) => `@${c.username!}`))];
              if (usernames.length === 0) {
                setCopyNotice('No @usernames found.');
                window.setTimeout(() => setCopyNotice(null), 2500);
                return;
              }
              void navigator.clipboard
                .writeText(usernames.join('\n'))
                .then(() => setCopyNotice(`Copied ${usernames.length} username${usernames.length === 1 ? '' : 's'}.`))
                .catch(() => setCopyNotice('Clipboard access failed.'))
                .finally(() => window.setTimeout(() => setCopyNotice(null), 2500));
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy usernames</span>
          </button>
          <button
            type="button"
            disabled={!electronConnected || filtered.length === 0}
            onClick={() => {
              const stamp = new Date().toISOString().slice(0, 10);
              onExportCsv(`contacts-${stamp}.csv`, buildContactsCsv(filtered, accountNames));
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#26303D] dark:bg-[#141A22] lg:col-span-8">
          <div className="grid grid-cols-12 gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-[#26303D] dark:bg-[#0D1117] dark:text-slate-400">
            <div className="col-span-5">Name</div>
            <div className="col-span-3">Username</div>
            <div className="col-span-4 text-right">Phone</div>
          </div>

          {loading ? (
            <div className="space-y-2 p-4">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-10 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No contacts found
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {contacts.length === 0
                  ? 'Connect and sync a Telegram account to load contacts.'
                  : 'No contacts matched your search.'}
              </p>
            </div>
          ) : (
            <div ref={parentRef} className="min-h-0 flex-1 overflow-auto">
              <div
                style={{
                  height: `${virtualizer.getTotalSize()}px`,
                  position: 'relative',
                  width: '100%',
                }}
              >
                {virtualizer.getVirtualItems().map((virtualRow) => {
                  const contact = filtered[virtualRow.index];
                  if (!contact) {
                    return null;
                  }
                  const key = `${contact.accountId}:${contact.telegramId}`;
                  const name = formatDisplayName(
                    contact.firstName,
                    contact.lastName,
                    contact.isDeleted,
                  );
                  const isSelected =
                    selectedContact !== null &&
                    `${selectedContact.accountId}:${selectedContact.telegramId}` === key;

                  return (
                    <button
                      type="button"
                      key={key}
                      onClick={() => setSelectedKey(key)}
                      style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: `${virtualRow.size}px`,
                        transform: `translateY(${virtualRow.start}px)`,
                      }}
                      className={`grid grid-cols-12 items-center gap-3 border-b border-slate-100 px-4 text-left text-sm transition-colors dark:border-[#1F2937] ${
                        isSelected
                          ? 'bg-slate-100 dark:bg-[#1C2430]'
                          : 'hover:bg-slate-50 dark:hover:bg-[#19202B]'
                      }`}
                    >
                      <div className="col-span-5 flex min-w-0 items-center gap-3">
                        <Avatar name={name} src={contact.photoUrl} size="sm" />
                        <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                          {name}
                        </span>
                      </div>
                      <div className="col-span-3 truncate text-xs text-slate-600 dark:text-slate-400">
                        {contact.username ? `@${contact.username}` : 'Not set'}
                      </div>
                      <div className="col-span-4 truncate text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                        {contact.phoneNumber ?? 'Not available'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-6 dark:border-[#26303D] dark:bg-[#141A22] lg:col-span-4">
          {selectedContact ? (
            <>
              <div className="flex items-center gap-4">
                <Avatar
                  name={formatDisplayName(
                    selectedContact.firstName,
                    selectedContact.lastName,
                    selectedContact.isDeleted,
                  )}
                  src={selectedContact.photoUrl}
                  size="lg"
                />
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
                    {formatDisplayName(
                      selectedContact.firstName,
                      selectedContact.lastName,
                      selectedContact.isDeleted,
                    )}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {selectedContact.isDeleted
                      ? 'Deleted Telegram account'
                      : selectedContact.isMutualContact
                        ? 'Mutual contact'
                        : 'Saved contact'}
                  </p>
                </div>
              </div>

              <dl className="mt-6 divide-y divide-slate-200 text-sm dark:divide-[#26303D]">
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Telegram ID</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {selectedContact.telegramId}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Username</dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    {selectedContact.username ? `@${selectedContact.username}` : 'Not set'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Phone</dt>
                  <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                    {selectedContact.phoneNumber ?? 'Not available'}
                  </dd>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-slate-500 dark:text-slate-400">Updated</dt>
                  <dd className="font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                    {formatRelativeTimestamp(selectedContact.updatedAt)}
                  </dd>
                </div>
              </dl>
            </>
          ) : (
            <div className="flex h-full min-h-40 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
              Select a contact to inspect details.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
