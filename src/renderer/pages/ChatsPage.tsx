import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { Search } from 'lucide-react';
import type { ChatRecord, MemberRole } from '../../shared/types';
import { formatMemberCount, formatRoleLabel } from '../lib/format';

interface ChatsPageProps {
  category: 'channels' | 'groups';
  chats: ChatRecord[];
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  scope: 'selected' | 'all';
  onScopeChange: (scope: 'selected' | 'all') => void;
}

type SortKey = 'name_asc' | 'name_desc' | 'members_desc' | 'id_asc';
type GroupTypeFilter = 'all' | 'basic_group' | 'supergroup';

export function ChatsPage({
  category,
  chats,
  loading,
  error,
  isOffline,
  scope,
  onScopeChange,
}: ChatsPageProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | MemberRole>('all');
  const [groupTypeFilter, setGroupTypeFilter] = useState<GroupTypeFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('name_asc');
  const parentRef = useRef<HTMLDivElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = chats.filter((chat) => {
      if (roleFilter !== 'all' && chat.role !== roleFilter) {
        return false;
      }
      if (category === 'groups' && groupTypeFilter !== 'all' && chat.kind !== groupTypeFilter) {
        return false;
      }
      if (q.length > 0) {
        const titleMatch = chat.title.toLowerCase().includes(q);
        const usernameMatch = chat.username ? chat.username.toLowerCase().includes(q) : false;
        const idMatch = chat.telegramId.toLowerCase().includes(q);
        return titleMatch || usernameMatch || idMatch;
      }
      return true;
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return a.title.localeCompare(b.title);
        case 'name_desc':
          return b.title.localeCompare(a.title);
        case 'members_desc':
          return (b.memberCount ?? -1) - (a.memberCount ?? -1);
        case 'id_asc':
          return a.telegramId.localeCompare(b.telegramId);
      }
    });
    return sorted;
  }, [chats, query, roleFilter, category, groupTypeFilter, sortBy]);

  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 52,
    overscan: 12,
  });

  const label = category === 'channels' ? 'channels' : 'groups';

  return (
    <div className="flex h-full min-h-0 flex-col space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${label} by name, @username, or ID…`}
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

        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | MemberRole)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
        >
          <option value="all">All roles</option>
          <option value="owner">Owner</option>
          <option value="admin">Admin</option>
          <option value="member">Member</option>
        </select>

        {category === 'groups' && (
          <select
            aria-label="Filter by group type"
            value={groupTypeFilter}
            onChange={(e) => setGroupTypeFilter(e.target.value as GroupTypeFilter)}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
          >
            <option value="all">All group types</option>
            <option value="basic_group">Basic group</option>
            <option value="supergroup">Supergroup</option>
          </select>
        )}

        <select
          aria-label="Sort rows"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
        >
          <option value="name_asc">Name (A–Z)</option>
          <option value="name_desc">Name (Z–A)</option>
          <option value="members_desc">Members (High–Low)</option>
          <option value="id_asc">Telegram ID</option>
        </select>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
        <span className="font-mono tabular-nums">
          Showing {filtered.length.toLocaleString()} of {chats.length.toLocaleString()} {label}
        </span>
        {isOffline && <span className="font-medium text-amber-700 dark:text-amber-400">Offline cached data</span>}
      </div>

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#26303D] dark:bg-[#141A22]">
        <div className="grid grid-cols-12 gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-[#26303D] dark:bg-[#0D1117] dark:text-slate-400">
          <div className="col-span-5">Name</div>
          <div className="col-span-2">Username</div>
          <div className="col-span-2">Telegram ID</div>
          <div className="col-span-1 text-right">Members</div>
          <div className="col-span-2 text-right">{category === 'groups' ? 'Type · Role' : 'Role'}</div>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center p-10 text-center">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              No {label} found
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {chats.length === 0
                ? 'Connect and sync a Telegram account to populate this list.'
                : 'Adjust your search query or filters.'}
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
                const chat = filtered[virtualRow.index];
                if (!chat) {
                  return null;
                }
                const typeText = chat.kind === 'basic_group' ? 'Basic' : 'Supergroup';
                return (
                  <div
                    key={`${chat.accountId}:${chat.telegramId}`}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className="grid grid-cols-12 items-center gap-3 border-b border-slate-100 px-4 text-sm hover:bg-slate-50 dark:border-[#1F2937] dark:hover:bg-[#1C2430]"
                  >
                    <div className="col-span-5 min-w-0">
                      <div className="truncate font-medium text-slate-900 dark:text-slate-100">
                        {chat.title}
                      </div>
                    </div>
                    <div className="col-span-2 truncate text-xs text-slate-600 dark:text-slate-400">
                      {chat.username ? `@${chat.username}` : 'Private'}
                    </div>
                    <div className="col-span-2 truncate font-mono text-xs tabular-nums text-slate-600 dark:text-slate-400">
                      {chat.telegramId}
                    </div>
                    <div className="col-span-1 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMemberCount(chat.memberCount)}
                    </div>
                    <div className="col-span-2 truncate text-right text-xs text-slate-700 dark:text-slate-300">
                      {category === 'groups'
                        ? `${typeText} · ${formatRoleLabel(chat.role)}`
                        : formatRoleLabel(chat.role)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
