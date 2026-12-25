import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, UserPlus } from 'lucide-react';
import type {
  AccountRecord,
  AppEventPayload,
  AppSettingsSnapshot,
  AuthFlowSnapshot,
  BulkJobSnapshot,
  ChatRecord,
  ChatTargetRef,
  ContactRecord,
  DashboardCounts,
  SyncProgressState,
  ThemeMode,
} from '../shared/types';
import { AuthFlowModal } from './components/AuthFlowModal';
import { BulkEditProfileModal } from './components/BulkEditProfileModal';
import { BulkJobDrawer } from './components/BulkJobDrawer';
import { JoinChatModal } from './components/JoinChatModal';
import { Sidebar, type NavSection } from './components/Sidebar';
import { AccountsPage } from './pages/AccountsPage';
import { ChatsPage } from './pages/ChatsPage';
import { ContactsPage } from './pages/ContactsPage';
import { DashboardPage } from './pages/DashboardPage';
import { SettingsPage } from './pages/SettingsPage';
import { SetupPage } from './pages/SetupPage';

const DEFAULT_COUNTS: DashboardCounts = {
  accounts: 0,
  channels: 0,
  groups: 0,
  supergroups: 0,
  basicGroups: 0,
  contacts: 0,
};

const BROWSER_SETTINGS: AppSettingsSnapshot = {
  theme: 'dark',
  credentials: {
    configured: false,
    encryptionAvailable: false,
    apiIdMasked: null,
    updatedAt: null,
    reason: 'Electron desktop runtime is required for OS encryption and TDLib sessions.',
  },
  selectedAccountId: null,
  dataDirectoryName: 'userData',
  isOnline: true,
  version: '0.1.0',
  tdlibVersion: '1.8.72',
};

const SECTION_TITLES: Record<NavSection, string> = {
  dashboard: 'Dashboard',
  accounts: 'Accounts',
  channels: 'Channels',
  groups: 'Groups',
  contacts: 'Contacts',
  settings: 'Settings',
};

export function App() {
  const bridge = window.telegramManager;
  const electronConnected = Boolean(bridge);

  const [section, setSection] = useState<NavSection>('dashboard');
  const [scope, setScope] = useState<'selected' | 'all'>('selected');
  const [settings, setSettings] = useState<AppSettingsSnapshot>(BROWSER_SETTINGS);
  const [accounts, setAccounts] = useState<AccountRecord[]>([]);
  const [authFlow, setAuthFlow] = useState<AuthFlowSnapshot | null>(null);
  const [syncMap, setSyncMap] = useState<Record<string, SyncProgressState>>({});
  const [counts, setCounts] = useState<DashboardCounts>(DEFAULT_COUNTS);
  const [channels, setChannels] = useState<ChatRecord[]>([]);
  const [groups, setGroups] = useState<ChatRecord[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [loadingBootstrap, setLoadingBootstrap] = useState(electronConnected);
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [bulkJob, setBulkJob] = useState<BulkJobSnapshot | null>(null);
  const [joinModalAccountIds, setJoinModalAccountIds] = useState<string[] | null>(null);
  const [editProfileAccountIds, setEditProfileAccountIds] = useState<string[] | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  const refreshData = useCallback(
    async (targetScope: 'selected' | 'all', accountId: string | null) => {
      if (!bridge) {
        return;
      }
      const [countsRes, channelsRes, groupsRes, contactsRes] = await Promise.all([
        bridge.getDashboardCounts({ scope: targetScope, accountId }),
        bridge.listChats({ scope: targetScope, accountId, category: 'channels', dedupe: false }),
        bridge.listChats({ scope: targetScope, accountId, category: 'groups', dedupe: false }),
        bridge.listContacts({ scope: targetScope, accountId }),
      ]);

      if (countsRes.ok) {
        setCounts(countsRes.data);
      } else {
        setGlobalError(countsRes.message);
      }
      if (channelsRes.ok) {
        setChannels(channelsRes.data);
      }
      if (groupsRes.ok) {
        setGroups(groupsRes.data);
      }
      if (contactsRes.ok) {
        setContacts(contactsRes.data);
      }
      setLoadingData(false);
    },
    [bridge],
  );

  useEffect(() => {
    if (!bridge) {
      return;
    }
    let mounted = true;
    void bridge.getAppState().then((res) => {
      if (!mounted) {
        return;
      }
      setLoadingBootstrap(false);
      if (res.ok) {
        setSettings(res.data.settings);
        setAccounts(res.data.accounts);
        setAuthFlow(res.data.authFlow);
        setSyncMap(res.data.syncProgressByAccount);
        setBulkJob(res.data.bulkJob);
      } else {
        setGlobalError(res.message);
      }
    });

    const unsubscribe = bridge.onEvent((event: AppEventPayload) => {
      switch (event.type) {
        case 'auth-flow':
          setAuthFlow(event.payload);
          break;
        case 'accounts-updated':
          setAccounts(event.payload);
          break;
        case 'sync-progress':
          setSyncMap((prev) => ({
            ...prev,
            [event.payload.accountId]: event.payload,
          }));
          break;
        case 'settings-updated':
          setSettings(event.payload);
          break;
        case 'bulk-job':
          setBulkJob(event.payload);
          break;
        case 'data-updated':
          void refreshData(scope, settings.selectedAccountId);
          break;
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [bridge, refreshData, scope, settings.selectedAccountId]);

  useEffect(() => {
    if (!bridge || !electronConnected || !settings.credentials.configured) {
      return;
    }
    let cancelled = false;
    void Promise.all([
      bridge.getDashboardCounts({ scope, accountId: settings.selectedAccountId }),
      bridge.listChats({ scope, accountId: settings.selectedAccountId, category: 'channels', dedupe: false }),
      bridge.listChats({ scope, accountId: settings.selectedAccountId, category: 'groups', dedupe: false }),
      bridge.listContacts({ scope, accountId: settings.selectedAccountId }),
    ]).then(([countsRes, channelsRes, groupsRes, contactsRes]) => {
      if (cancelled) {
        return;
      }
      if (countsRes.ok) {
        setCounts(countsRes.data);
      } else {
        setGlobalError(countsRes.message);
      }
      if (channelsRes.ok) {
        setChannels(channelsRes.data);
      }
      if (groupsRes.ok) {
        setGroups(groupsRes.data);
      }
      if (contactsRes.ok) {
        setContacts(contactsRes.data);
      }
      setLoadingData(false);
    });
    return () => {
      cancelled = true;
    };
  }, [bridge, electronConnected, settings.credentials.configured, settings.selectedAccountId, scope]);

  const selectedAccount =
    accounts.find((a) => a.id === settings.selectedAccountId) ?? accounts[0] ?? null;
  const activeSyncProgress = selectedAccount ? (syncMap[selectedAccount.id] ?? null) : null;
  const canAddAccount = electronConnected && settings.credentials.configured;

  const handleSaveCredentials = async (apiId: string, apiHash: string) => {
    if (!bridge) {
      return;
    }
    setBusyAction(true);
    setGlobalError(null);
    const res = await bridge.saveCredentials({ apiId, apiHash });
    setBusyAction(false);
    if (!res.ok) {
      setGlobalError(res.message);
      return;
    }
    setSettings((prev) => ({ ...prev, credentials: res.data }));
  };

  const handleAddAccount = async () => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    const res = await bridge.startAddAccount();
    if (!res.ok) {
      setGlobalError(res.message);
    }
  };

  const handleSelectAccount = async (accountId: string) => {
    if (!bridge) {
      return;
    }
    const res = await bridge.selectAccount({ accountId });
    if (res.ok) {
      setSettings(res.data);
    } else {
      setGlobalError(res.message);
    }
  };

  const handleSync = async (accountId?: string) => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    if (scope === 'all' && !accountId) {
      const res = await bridge.syncAllAccounts();
      if (!res.ok) {
        setGlobalError(res.message);
      }
      return;
    }
    const target = accountId ?? selectedAccount?.id;
    if (!target) {
      return;
    }
    const res = await bridge.syncAccount({ accountId: target });
    if (!res.ok) {
      setGlobalError(res.message);
    }
  };

  const handleReconnect = async (accountId: string) => {
    if (!bridge) {
      return;
    }
    const res = await bridge.reconnectAccount({ accountId });
    if (!res.ok) {
      setGlobalError(res.message);
    }
  };

  const handleLogout = async (accountId: string) => {
    if (!bridge) {
      return;
    }
    const res = await bridge.logoutAccount({ accountId, confirmed: true });
    if (!res.ok) {
      setGlobalError(res.message);
    } else {
      void refreshData(scope, null);
    }
  };

  const handleSetTheme = async (theme: ThemeMode) => {
    if (!bridge) {
      setSettings((prev) => ({ ...prev, theme }));
      return;
    }
    const res = await bridge.setTheme({ theme });
    if (res.ok) {
      setSettings(res.data);
    }
  };

  const handleOpenDataFolder = async () => {
    if (!bridge) {
      return;
    }
    const res = await bridge.openDataFolder();
    if (!res.ok) {
      setGlobalError(res.message);
    }
  };

  const handleDeleteAllData = async () => {
    if (!bridge) {
      return;
    }
    const res = await bridge.deleteAllLocalData({
      confirmationText: 'DELETE ALL LOCAL DATA',
    });
    if (res.ok) {
      setSettings(res.data.settings);
      setAccounts(res.data.accounts);
      setAuthFlow(res.data.authFlow);
      setSyncMap({});
      setBulkJob(null);
      setCounts(DEFAULT_COUNTS);
      setChannels([]);
      setGroups([]);
      setContacts([]);
      setSection('dashboard');
    } else {
      setGlobalError(res.message);
    }
  };

  const handleBulkLeave = async (targets: ChatTargetRef[], delaySeconds: number) => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    const res = await bridge.startBulkLeave({ targets, delaySeconds });
    if (res.ok) {
      setBulkJob(res.data);
    } else {
      setGlobalError(res.message);
    }
  };

  const handleBulkArchive = async (targets: ChatTargetRef[], archived: boolean) => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    const res = await bridge.startBulkArchive({ targets, archived });
    if (res.ok) {
      setBulkJob(res.data);
    } else {
      setGlobalError(res.message);
    }
  };

  const handleBulkMute = async (targets: ChatTargetRef[], muted: boolean) => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    const res = await bridge.startBulkMute({ targets, muted });
    if (res.ok) {
      setBulkJob(res.data);
    } else {
      setGlobalError(res.message);
    }
  };

  const handleBulkSyncAccounts = async (accountIds: string[]) => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    const res = await bridge.bulkSyncAccounts({ accountIds });
    if (!res.ok) {
      setGlobalError(res.message);
    }
  };

  const handleBulkReconnectAccounts = async (accountIds: string[]) => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    const res = await bridge.bulkReconnectAccounts({ accountIds });
    if (!res.ok) {
      setGlobalError(res.message);
    }
  };

  const handleUpdateAccountMeta = async (
    accountId: string,
    label: string | null,
    notes: string | null,
  ) => {
    if (!bridge) {
      return;
    }
    const res = await bridge.updateAccountMeta({ accountId, label, notes });
    if (res.ok) {
      setAccounts((prev) => prev.map((a) => (a.id === res.data.id ? res.data : a)));
    } else {
      setGlobalError(res.message);
    }
  };

  const handleExportCsv = async (defaultFilename: string, content: string) => {
    if (!bridge) {
      return;
    }
    setGlobalError(null);
    const res = await bridge.exportCsv({ defaultFilename, content });
    if (!res.ok) {
      setGlobalError(res.message);
    }
  };

  if (loadingBootstrap) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F7F8FA] text-sm text-slate-600 dark:bg-[#0D1117] dark:text-slate-300">
        Loading Telegram Account Manager…
      </div>
    );
  }

  const showSetupGate = electronConnected && !settings.credentials.configured && section !== 'settings';

  return (
    <div className="flex h-full w-full overflow-hidden bg-[#F7F8FA] text-slate-900 dark:bg-[#0D1117] dark:text-slate-100">
      <Sidebar
        activeSection={section}
        onNavigate={setSection}
        accounts={accounts}
        selectedAccountId={settings.selectedAccountId}
        onSelectAccount={(id) => void handleSelectAccount(id)}
        onAddAccount={() => void handleAddAccount()}
        theme={settings.theme}
        onToggleTheme={() => void handleSetTheme(settings.theme === 'dark' ? 'light' : 'dark')}
        canAddAccount={canAddAccount}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 dark:border-[#26303D] dark:bg-[#141A22]">
          <h1 className="whitespace-nowrap text-base font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {showSetupGate ? 'First-run setup' : SECTION_TITLES[section]}
          </h1>

          <div className="flex items-center gap-2.5">
            {accounts.length > 0 && section !== 'settings' && (
              <button
                type="button"
                disabled={!electronConnected}
                onClick={() =>
                  setJoinModalAccountIds(
                    selectedAccount ? [selectedAccount.id] : accounts.map((a) => a.id),
                  )
                }
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Join chat</span>
              </button>
            )}
            {selectedAccount && section !== 'accounts' && section !== 'settings' && (
              <button
                type="button"
                disabled={!electronConnected}
                onClick={() => void handleSync()}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-40 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-[#1C2430]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Sync</span>
              </button>
            )}
            <button
              type="button"
              disabled={!canAddAccount}
              onClick={() => void handleAddAccount()}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#1D6FA5] px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-[#165A87] disabled:opacity-40"
            >
              <Plus className="h-4 w-4" />
              <span>Add account</span>
            </button>
          </div>
        </header>

        {!electronConnected && (
          <div className="border-b border-amber-200 bg-amber-50 px-6 py-2.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
            Browser preview mode: live TDLib sessions, OS encryption, and local SQLite run exclusively inside the Electron desktop app on Windows x64. No mock data is loaded.
          </div>
        )}

        <main className="min-h-0 flex-1 overflow-auto p-6">
          {showSetupGate ? (
            <SetupPage
              credentialStatus={settings.credentials}
              electronConnected={electronConnected}
              busy={busyAction}
              error={globalError}
              onSaveCredentials={(id, hash) => void handleSaveCredentials(id, hash)}
            />
          ) : section === 'dashboard' ? (
            <DashboardPage
              scope={scope}
              onScopeChange={setScope}
              counts={counts}
              loading={loadingData}
              error={globalError}
              selectedAccount={selectedAccount}
              syncProgress={activeSyncProgress}
              isOnline={settings.isOnline}
              canSync={electronConnected && accounts.length > 0}
              canAddAccount={canAddAccount}
              onSync={() => void handleSync()}
              onAddAccount={() => void handleAddAccount()}
            />
          ) : section === 'accounts' ? (
            <AccountsPage
              accounts={accounts}
              selectedAccountId={settings.selectedAccountId}
              loading={loadingData}
              canAddAccount={canAddAccount}
              electronConnected={electronConnected}
              onAddAccount={() => void handleAddAccount()}
              onSelectAccount={(id) => void handleSelectAccount(id)}
              onSyncAccount={(id) => void handleSync(id)}
              onReconnectAccount={(id) => void handleReconnect(id)}
              onLogoutAccount={(id) => void handleLogout(id)}
              onOpenJoinModal={(ids) => setJoinModalAccountIds(ids)}
              onOpenEditProfileModal={(ids) => setEditProfileAccountIds(ids)}
              onBulkSyncAccounts={(ids) => void handleBulkSyncAccounts(ids)}
              onBulkReconnectAccounts={(ids) => void handleBulkReconnectAccounts(ids)}
              onUpdateAccountMeta={(id, label, notes) =>
                void handleUpdateAccountMeta(id, label, notes)
              }
            />
          ) : section === 'channels' ? (
            <ChatsPage
              category="channels"
              chats={channels}
              accounts={accounts}
              loading={loadingData}
              error={globalError}
              isOffline={!settings.isOnline}
              electronConnected={electronConnected}
              scope={scope}
              onScopeChange={setScope}
              onOpenJoinModal={() =>
                setJoinModalAccountIds(
                  selectedAccount ? [selectedAccount.id] : accounts.map((a) => a.id),
                )
              }
              onBulkLeave={(targets, delay) => void handleBulkLeave(targets, delay)}
              onBulkArchive={(targets, archived) => void handleBulkArchive(targets, archived)}
              onBulkMute={(targets, muted) => void handleBulkMute(targets, muted)}
              onExportCsv={(file, content) => void handleExportCsv(file, content)}
            />
          ) : section === 'groups' ? (
            <ChatsPage
              category="groups"
              chats={groups}
              accounts={accounts}
              loading={loadingData}
              error={globalError}
              isOffline={!settings.isOnline}
              electronConnected={electronConnected}
              scope={scope}
              onScopeChange={setScope}
              onOpenJoinModal={() =>
                setJoinModalAccountIds(
                  selectedAccount ? [selectedAccount.id] : accounts.map((a) => a.id),
                )
              }
              onBulkLeave={(targets, delay) => void handleBulkLeave(targets, delay)}
              onBulkArchive={(targets, archived) => void handleBulkArchive(targets, archived)}
              onBulkMute={(targets, muted) => void handleBulkMute(targets, muted)}
              onExportCsv={(file, content) => void handleExportCsv(file, content)}
            />
          ) : section === 'contacts' ? (
            <ContactsPage
              contacts={contacts}
              accounts={accounts}
              loading={loadingData}
              error={globalError}
              isOffline={!settings.isOnline}
              electronConnected={electronConnected}
              scope={scope}
              onScopeChange={setScope}
              onExportCsv={(file, content) => void handleExportCsv(file, content)}
            />
          ) : (
            <SettingsPage
              settings={settings}
              electronConnected={electronConnected}
              onSetTheme={(t) => void handleSetTheme(t)}
              onSaveCredentials={(id, hash) => void handleSaveCredentials(id, hash)}
              onOpenDataFolder={() => void handleOpenDataFolder()}
              onDeleteAllData={() => void handleDeleteAllData()}
            />
          )}
        </main>
      </div>

      <AuthFlowModal
        flow={authFlow}
        onSubmitPhone={(phoneNumber) => {
          if (bridge) void bridge.submitPhoneNumber({ phoneNumber });
        }}
        onRequestQr={() => {
          if (bridge) void bridge.requestQrLogin();
        }}
        onSubmitCode={(code) => {
          if (bridge) void bridge.submitAuthCode({ code });
        }}
        onResendCode={() => {
          if (bridge) void bridge.resendAuthCode();
        }}
        onSubmitPassword={(password) => {
          if (bridge) void bridge.submitPassword({ password });
        }}
        onSubmitEmail={(emailAddress) => {
          if (bridge) void bridge.submitEmailAddress({ emailAddress });
        }}
        onSubmitEmailCode={(code) => {
          if (bridge) void bridge.submitEmailCode({ code });
        }}
        onCancel={() => {
          if (bridge) void bridge.cancelPendingLogin();
        }}
      />

      <JoinChatModal
        open={joinModalAccountIds !== null}
        accounts={accounts}
        initialSelectedAccountIds={joinModalAccountIds ?? []}
        onClose={() => setJoinModalAccountIds(null)}
        onResolveTarget={(target, accountId) => {
          if (!bridge) {
            return Promise.resolve({
              ok: false,
              errorCode: 'NO_DESKTOP',
              message: 'Desktop runtime required.',
            });
          }
          return bridge.resolveJoinTarget({ target, accountId });
        }}
        onStartJoin={async (input) => {
          if (!bridge) {
            return {
              ok: false,
              errorCode: 'NO_DESKTOP',
              message: 'Desktop runtime required.',
            };
          }
          const res = await bridge.startBulkJoin(input);
          if (res.ok) {
            setBulkJob(res.data);
          }
          return res;
        }}
      />

      <BulkEditProfileModal
        open={editProfileAccountIds !== null}
        accounts={accounts.filter((a) => (editProfileAccountIds ?? []).includes(a.id))}
        onClose={() => setEditProfileAccountIds(null)}
        onSubmit={async (input) => {
          if (!bridge) {
            return {
              ok: false,
              errorCode: 'NO_DESKTOP',
              message: 'Desktop runtime required.',
            };
          }
          const res = await bridge.startBulkEditProfile(input);
          if (res.ok) {
            setBulkJob(res.data);
          }
          return res;
        }}
      />

      <BulkJobDrawer
        job={bulkJob}
        onCancel={() => {
          if (bridge) void bridge.cancelBulkJob();
        }}
        onDismiss={() => setBulkJob(null)}
      />
    </div>
  );
}

export default App;
