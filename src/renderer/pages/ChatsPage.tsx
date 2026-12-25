import { useMemo, useRef, useState } from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  Archive,
  ArchiveRestore,
  Bell,
  BellOff,
  Copy,
  Download,
  LogOut,
  Search,
  UserPlus,
} from 'lucide-react';
import { buildChatsCsv, formatDisplayName } from '../../shared/domain';
import type { AccountRecord, ChatRecord, ChatTargetRef, MemberRole } from '../../shared/types';
import { ConfirmModal } from '../components/ConfirmModal';
import { formatMemberCount, formatRoleLabel } from '../lib/format';

interface ChatsPageProps {
  category: 'channels' | 'groups';
  chats: ChatRecord[];
  accounts: AccountRecord[];
  loading: boolean;
  error: string | null;
  isOffline: boolean;
  electronConnected: boolean;
  scope: 'selected' | 'all';
  onScopeChange: (scope: 'selected' | 'all') => void;
  onOpenJoinModal: () => void;
  onBulkLeave: (targets: ChatTargetRef[], delaySeconds: number) => void;
  onBulkArchive: (targets: ChatTargetRef[], archived: boolean) => void;
  onBulkMute: (targets: ChatTargetRef[], muted: boolean) => void;
  onExportCsv: (defaultFilename: string, content: string) => void;
}

type SortKey = 'name_asc' | 'name_desc' | 'members_desc' | 'id_asc';
type GroupTypeFilter = 'all' | 'basic_group' | 'supergroup';
type ArchiveFilter = 'all' | 'main' | 'archived';
type MuteFilter = 'all' | 'muted' | 'unmuted';

export function ChatsPage({
  category,
  chats,
  accounts,
  loading,
  error,
  isOffline,
  electronConnected,
  scope,
  onScopeChange,
  onOpenJoinModal,
  onBulkLeave,
  onBulkArchive,
  onBulkMute,
  onExportCsv,
}: ChatsPageProps) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | MemberRole>('all');
  const [groupTypeFilter, setGroupTypeFilter] = useState<GroupTypeFilter>('all');
  const [archiveFilter, setArchiveFilter] = useState<ArchiveFilter>('all');
  const [muteFilter, setMuteFilter] = useState<MuteFilter>('all');
  const [sortBy, setSortBy] = useState<SortKey>('name_asc');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [leaveConfirmTargets, setLeaveConfirmTargets] = useState<ChatTargetRef[] | null>(null);
  const [leaveDelaySeconds, setLeaveDelaySeconds] = useState(2);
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
    const list = chats.filter((chat) => {
      if (roleFilter !== 'all' && chat.role !== roleFilter) {
        return false;
      }
      if (category === 'groups' && groupTypeFilter !== 'all' && chat.kind !== groupTypeFilter) {
        return false;
      }
      if (archiveFilter === 'main' && chat.isArchived) {
        return false;
      }
      if (archiveFilter === 'archived' && !chat.isArchived) {
        return false;
      }
      if (muteFilter === 'muted' && !chat.isMuted) {
        return false;
      }
      if (muteFilter === 'unmuted' && chat.isMuted) {
        return false;
      }
      if (q.length > 0) {
        const titleMatch = chat.title.toLowerCase().includes(q);
        const usernameMatch = chat.username ? chat.username.toLowerCase().includes(q) : false;
        const idMatch = chat.telegramId.toLowerCase().includes(q);
        const accName = (accountNames.get(chat.accountId) ?? '').toLowerCase();
        return titleMatch || usernameMatch || idMatch || accName.includes(q);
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
  }, [chats, query, roleFilter, category, groupTypeFilter, archiveFilter, muteFilter, sortBy, accountNames]);

  const virtualizer = useVirtualizer({
    count: filtered.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 12,
  });

  const selectedChats = useMemo(
    () => filtered.filter((c) => selectedKeys.has(`${c.accountId}:${c.telegramId}`)),
    [filtered, selectedKeys],
  );

  const selectedTargets: ChatTargetRef[] = useMemo(
    () =>
      selectedChats.map((c) => ({
        accountId: c.accountId,
        telegramId: c.telegramId,
        title: c.title,
      })),
    [selectedChats],
  );

  const allFilteredSelected =
    filtered.length > 0 && selectedChats.length === filtered.length;

  const toggleRow = (chat: ChatRecord) => {
    const key = `${chat.accountId}:${chat.telegramId}`;
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedKeys(new Set());
      return;
    }
    const next = new Set<string>();
    for (const c of filtered) {
      next.add(`${c.accountId}:${c.telegramId}`);
    }
    setSelectedKeys(next);
  };

  const handleCopyLinks = async () => {
    const source = selectedChats.length > 0 ? selectedChats : filtered;
    const links = source
      .filter((c) => Boolean(c.username))
      .map((c) => `https://t.me/${c.username!}`);
    const unique = [...new Set(links)];
    if (unique.length === 0) {
      setCopyNotice('No public @username links in selection.');
      window.setTimeout(() => setCopyNotice(null), 2500);
      return;
    }
    try {
      await navigator.clipboard.writeText(unique.join('\n'));
      setCopyNotice(`Copied ${unique.length} link${unique.length === 1 ? '' : 's'}.`);
    } catch {
      setCopyNotice('Clipboard access failed.');
    }
    window.setTimeout(() => setCopyNotice(null), 2500);
  };

  const handleExport = () => {
    const source = selectedChats.length > 0 ? selectedChats : filtered;
    const csv = buildChatsCsv(source, accountNames);
    const stamp = new Date().toISOString().slice(0, 10);
    onExportCsv(`${category}-${stamp}.csv`, csv);
  };

  const label = category === 'channels' ? 'channels' : 'groups';

  return (
    <div className="flex h-full min-h-0 flex-col space-y-3">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${label} by name, @username, account, or ID…`}
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
          />
        </div>

        <div className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-100 p-1 dark:border-[#26303D] dark:bg-[#141A22]">
          <button
            type="button"
            onClick={() => {
              setSelectedKeys(new Set());
              onScopeChange('selected');
            }}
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
            onClick={() => {
              setSelectedKeys(new Set());
              onScopeChange('all');
            }}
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
          className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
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
            className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
          >
            <option value="all">All types</option>
            <option value="basic_group">Basic</option>
            <option value="supergroup">Supergroup</option>
          </select>
        )}

        <select
          aria-label="Filter by archive"
          value={archiveFilter}
          onChange={(e) => setArchiveFilter(e.target.value as ArchiveFilter)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
        >
          <option value="all">Main + Archive</option>
          <option value="main">Main only</option>
          <option value="archived">Archived</option>
        </select>

        <select
          aria-label="Filter by mute"
          value={muteFilter}
          onChange={(e) => setMuteFilter(e.target.value as MuteFilter)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
        >
          <option value="all">All alerts</option>
          <option value="muted">Muted</option>
          <option value="unmuted">Unmuted</option>
        </select>

        <select
          aria-label="Sort rows"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-[#1D6FA5] focus:outline-none dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-100"
        >
          <option value="name_asc">Name (A–Z)</option>
          <option value="name_desc">Name (Z–A)</option>
          <option value="members_desc">Members (High–Low)</option>
          <option value="id_asc">Telegram ID</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-3">
          <span className="font-mono tabular-nums">
            Showing {filtered.length.toLocaleString()} of {chats.length.toLocaleString()} {label}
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
            disabled={!electronConnected || accounts.length === 0}
            onClick={onOpenJoinModal}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Join chat</span>
          </button>
          <button
            type="button"
            disabled={!electronConnected || filtered.length === 0}
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {selectedChats.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#1D6FA5]/40 bg-[#1D6FA5]/10 px-4 py-2.5 dark:border-[#3B92CC]/40 dark:bg-[#1D6FA5]/15">
          <div className="flex items-center gap-3 text-xs font-medium text-slate-900 dark:text-slate-100">
            <span className="font-mono tabular-nums">{selectedChats.length} selected</span>
            <button
              type="button"
              onClick={() => setSelectedKeys(new Set())}
              className="text-slate-600 underline hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onBulkArchive(selectedTargets, true);
                setSelectedKeys(new Set());
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-200 dark:hover:bg-[#1C2430]"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Archive</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBulkArchive(selectedTargets, false);
                setSelectedKeys(new Set());
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-200 dark:hover:bg-[#1C2430]"
            >
              <ArchiveRestore className="h-3.5 w-3.5" />
              <span>Unarchive</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBulkMute(selectedTargets, true);
                setSelectedKeys(new Set());
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-200 dark:hover:bg-[#1C2430]"
            >
              <BellOff className="h-3.5 w-3.5" />
              <span>Mute</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onBulkMute(selectedTargets, false);
                setSelectedKeys(new Set());
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-200 dark:hover:bg-[#1C2430]"
            >
              <Bell className="h-3.5 w-3.5" />
              <span>Unmute</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyLinks()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-[#141A22] dark:text-slate-200 dark:hover:bg-[#1C2430]"
            >
              <Copy className="h-3.5 w-3.5" />
              <span>Copy links</span>
            </button>
            <button
              type="button"
              onClick={() => setLeaveConfirmTargets(selectedTargets)}
              className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 dark:border-red-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Leave selected</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-[#26303D] dark:bg-[#141A22]">
        <div className="grid grid-cols-12 items-center gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-medium text-slate-600 dark:border-[#26303D] dark:bg-[#0D1117] dark:text-slate-400">
          <div className="col-span-5 flex items-center gap-3">
            <input
              type="checkbox"
              aria-label={`Select all visible ${label}`}
              checked={allFilteredSelected}
              onChange={toggleSelectAllFiltered}
              className="h-4 w-4 rounded border-slate-300 text-[#1D6FA5] focus:ring-[#1D6FA5]"
            />
            <span>Name</span>
          </div>
          <div className="col-span-2">Username</div>
          <div className="col-span-2">Telegram ID</div>
          <div className="col-span-1 text-right">Members</div>
          <div className="col-span-2 text-right">{category === 'groups' ? 'Type · Role' : 'Role · Action'}</div>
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
                const key = `${chat.accountId}:${chat.telegramId}`;
                const checked = selectedKeys.has(key);
                const typeText = chat.kind === 'basic_group' ? 'Basic' : 'Supergroup';
                const accountLabel = accountNames.get(chat.accountId) ?? chat.accountId;

                return (
                  <div
                    key={key}
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      width: '100%',
                      height: `${virtualRow.size}px`,
                      transform: `translateY(${virtualRow.start}px)`,
                    }}
                    className={`grid grid-cols-12 items-center gap-3 border-b border-slate-100 px-4 text-sm transition-colors dark:border-[#1F2937] ${
                      checked
                        ? 'bg-[#1D6FA5]/8 dark:bg-[#1D6FA5]/15'
                        : 'hover:bg-slate-50 dark:hover:bg-[#1C2430]'
                    }`}
                  >
                    <div className="col-span-5 flex min-w-0 items-center gap-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${chat.title}`}
                        checked={checked}
                        onChange={() => toggleRow(chat)}
                        className="h-4 w-4 shrink-0 rounded border-slate-300 text-[#1D6FA5] focus:ring-[#1D6FA5]"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 truncate font-medium text-slate-900 dark:text-slate-100">
                          <span className="truncate">{chat.title}</span>
                          {chat.isArchived && (
                            <span title="Archived" className="shrink-0 text-slate-400">
                              <Archive className="h-3.5 w-3.5" />
                            </span>
                          )}
                          {chat.isMuted && (
                            <span title="Muted" className="shrink-0 text-slate-400">
                              <BellOff className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                        {scope === 'all' && (
                          <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                            {accountLabel}
                          </div>
                        )}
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
                    <div className="col-span-2 flex items-center justify-end gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <span className="truncate">
                        {category === 'groups'
                          ? `${typeText} · ${formatRoleLabel(chat.role)}`
                          : formatRoleLabel(chat.role)}
                      </span>
                      <button
                        type="button"
                        disabled={!electronConnected}
                        title={`Leave ${chat.title}`}
                        aria-label={`Leave ${chat.title}`}
                        onClick={() =>
                          setLeaveConfirmTargets([
                            {
                              accountId: chat.accountId,
                              telegramId: chat.telegramId,
                              title: chat.title,
                            },
                          ])
                        }
                        className="shrink-0 rounded p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-30 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={leaveConfirmTargets !== null}
        title={
          leaveConfirmTargets && leaveConfirmTargets.length === 1
            ? `Leave "${leaveConfirmTargets[0]!.title}"?`
            : `Leave ${leaveConfirmTargets?.length ?? 0} selected ${label}?`
        }
        description={
          leaveConfirmTargets
            ? leaveConfirmTargets.length === 1
              ? 'This calls Telegram leaveChat for this account and removes the chat from your local list.'
              : `This sequentially calls Telegram leaveChat for ${leaveConfirmTargets.length} selected chat membership${leaveConfirmTargets.length === 1 ? '' : 's'} with a ${leaveDelaySeconds}s delay and stops automatically on FLOOD_WAIT.`
            : ''
        }
        confirmLabel={
          leaveConfirmTargets && leaveConfirmTargets.length > 1
            ? `Leave ${leaveConfirmTargets.length} chats`
            : 'Leave chat'
        }
        danger
        onCancel={() => setLeaveConfirmTargets(null)}
        onConfirm={() => {
          if (leaveConfirmTargets) {
            const targets = leaveConfirmTargets;
            setLeaveConfirmTargets(null);
            setSelectedKeys(new Set());
            onBulkLeave(targets, leaveDelaySeconds);
          }
        }}
      />
      {/* Delay selector tucked quietly only when needed? Keep simple helper */}
      {selectedChats.length > 1 && (
        <div className="flex items-center justify-end gap-2 text-xs text-slate-500 dark:text-slate-400">
          <label htmlFor="bulk-leave-delay">Leave pacing delay (s):</label>
          <input
            id="bulk-leave-delay"
            type="number"
            min={1}
            max={30}
            value={leaveDelaySeconds}
            onChange={(e) => {
              const v = Number.parseInt(e.target.value, 10);
              setLeaveDelaySeconds(Number.isFinite(v) ? Math.max(1, Math.min(30, v)) : 2);
            }}
            className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5 text-center font-mono text-xs tabular-nums text-slate-900 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
          />
        </div>
      )}
    </div>
  );
}
