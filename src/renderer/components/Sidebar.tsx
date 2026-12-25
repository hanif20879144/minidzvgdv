import {
  LayoutDashboard,
  Users,
  Radio,
  UsersRound,
  BookUser,
  Settings,
  Sun,
  Moon,
  Plus,
} from 'lucide-react';
import { formatDisplayName } from '../../shared/domain';
import type { AccountRecord, ThemeMode } from '../../shared/types';
import { formatAccountStatusLabel } from '../lib/format';

export type NavSection =
  | 'dashboard'
  | 'accounts'
  | 'channels'
  | 'groups'
  | 'contacts'
  | 'settings';

interface SidebarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  accounts: AccountRecord[];
  selectedAccountId: string | null;
  onSelectAccount: (accountId: string) => void;
  onAddAccount: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  canAddAccount: boolean;
}

const NAV_ITEMS: ReadonlyArray<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'accounts', label: 'Accounts', icon: Users },
  { id: 'channels', label: 'Channels', icon: Radio },
  { id: 'groups', label: 'Groups', icon: UsersRound },
  { id: 'contacts', label: 'Contacts', icon: BookUser },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeSection,
  onNavigate,
  accounts,
  selectedAccountId,
  onSelectAccount,
  onAddAccount,
  theme,
  onToggleTheme,
  canAddAccount,
}: SidebarProps) {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-[#26303D] dark:bg-[#141A22]">
      <div className="border-b border-slate-200 px-5 py-4 dark:border-[#26303D]">
        <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
          Telegram Account Manager
        </div>
      </div>

      <div className="border-b border-slate-200 px-4 py-3 dark:border-[#26303D]">
        <label
          htmlFor="sidebar-account-switcher"
          className="block text-xs font-medium text-slate-500 dark:text-slate-400"
        >
          Active account
        </label>
        <div className="mt-1.5 flex items-center gap-2">
          <select
            id="sidebar-account-switcher"
            value={selectedAccountId ?? ''}
            onChange={(e) => {
              if (e.target.value) {
                onSelectAccount(e.target.value);
              }
            }}
            disabled={accounts.length === 0}
            className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:border-[#1D6FA5] focus:outline-none disabled:opacity-60 dark:border-slate-600 dark:bg-[#0D1117] dark:text-slate-100"
          >
            {accounts.length === 0 ? (
              <option value="">No accounts added</option>
            ) : (
              accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {formatDisplayName(acc.firstName, acc.lastName)} ({formatAccountStatusLabel(acc.status)})
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            title="Add account"
            aria-label="Add account"
            disabled={!canAddAccount}
            onClick={onAddAccount}
            className="shrink-0 rounded-md border border-slate-300 p-1.5 text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-3" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#1D6FA5] text-white'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-[#1C2430]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 px-4 py-3 dark:border-[#26303D]">
        <button
          type="button"
          onClick={onToggleTheme}
          className="flex w-full items-center justify-between rounded-md border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-[#1C2430]"
        >
          <span>{theme === 'dark' ? 'Dark theme' : 'Light theme'}</span>
          {theme === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
}
