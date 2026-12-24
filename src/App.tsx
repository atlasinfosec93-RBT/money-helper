import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AppShell, type CloudUserSummary } from './components/layout/AppShell';
import { CommandPalette } from './components/modals/CommandPalette';
import {
  TransactionModal,
  type TransactionPreset,
} from './components/modals/TransactionModal';
import { ToastStack } from './components/ui/Primitives';
import { AnalyticsView } from './components/views/AnalyticsView';
import {
  AssistantView,
  type AiPlanApplySelection,
} from './components/views/AssistantView';
import { BudgetsView } from './components/views/BudgetsView';
import { GoalsView } from './components/views/GoalsView';
import { ObligationsView } from './components/views/ObligationsView';
import { OverviewView } from './components/views/OverviewView';
import { SettingsView } from './components/views/SettingsView';
import { TransactionsView } from './components/views/TransactionsView';
import { auth } from './firebase';
import type {
  AppSettings,
  Budget,
  NavSection,
  RecurringBill,
  SavingsGoal,
  SlefRecord,
  ToastMessage,
  Transaction,
  TransactionType,
} from './types/finance';
import {
  DEFAULT_ALLOCATOR_PROFILE,
  saveAllocatorProfile,
} from './utils/algerianAllocator';
import { applySlefPayment, markBillAsPaid } from './utils/billsAndSlef';
import {
  clearAllCloudData,
  deleteBillCloud,
  deleteBudgetCloud,
  deleteGoalCloud,
  deleteSlefCloud,
  deleteTransactionCloud,
  pushLocalStateToCloud,
  saveSettingsCloud,
  signInWithGooglePopup,
  signOutFromCloud,
  subscribeUserCloudState,
  upsertBillCloud,
  upsertBudgetCloud,
  upsertGoalCloud,
  upsertSlefCloud,
  upsertTransactionCloud,
} from './utils/cloudSync';
import { formatDZD, toISODate } from './utils/formatters';
import { translateCategory } from './utils/i18n';
import {
  clearAllDataState,
  loadPersistedState,
  resetToDemoState,
  saveBills,
  saveBudgets,
  saveGoals,
  saveSettings,
  saveSlef,
  saveTransactions,
} from './utils/storage';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [initial] = useState(() => loadPersistedState());
  const [transactions, setTransactions] = useState<Transaction[]>(
    initial.transactions
  );
  const [budgets, setBudgets] = useState<Budget[]>(initial.budgets);
  const [goals, setGoals] = useState<SavingsGoal[]>(initial.goals);
  const [bills, setBills] = useState<RecurringBill[]>(initial.bills);
  const [slef, setSlef] = useState<SlefRecord[]>(initial.slef);
  const [settings, setSettings] = useState<AppSettings>(initial.settings);

  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [txModalOpen, setTxModalOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txPreset, setTxPreset] = useState<TransactionPreset | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Firebase Auth & Sync State
  const [authReady, setAuthReady] = useState(false);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [syncStatus, setSyncStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const pushedForUidRef = useRef<string | null>(null);

  const latestStateRef = useRef({
    transactions,
    budgets,
    goals,
    bills,
    slef,
    settings,
  });
  latestStateRef.current = {
    transactions,
    budgets,
    goals,
    bills,
    slef,
    settings,
  };

  // Sync HTML dark class and language/RTL direction with settings
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.lang = settings.language;
    root.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
  }, [settings.theme, settings.language]);

  const notify = useCallback(
    (
      title: string,
      description?: string,
      variant: ToastMessage['variant'] = 'success'
    ) => {
      const id = makeId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auth State Subscription
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setCloudUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        pushedForUidRef.current = null;
        setSyncStatus('local');
        setSyncError(null);
      }
    });
    return () => unsub();
  }, []);

  // Global keyboard shortcuts (Cmd/Ctrl+K: Command Palette, N: New Transaction, B: Toggle Balance Privacy)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!txModalOpen) {
          setPaletteOpen((prev) => !prev);
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (txModalOpen || paletteOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;

      const key = e.key.toLowerCase();
      if (key === 'n') {
        e.preventDefault();
        setEditingTx(null);
        setTxPreset(null);
        setTxModalOpen(true);
      } else if (key === 'b') {
        e.preventDefault();
        setSettings((prev) => {
          const next = { ...prev, showBalances: !prev.showBalances };
          saveSettings(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [txModalOpen, paletteOpen]);

  // Cloud Firestore Subscription (guarded strictly on authReady + verified user)
  useEffect(() => {
    if (!authReady || !cloudUser) return;

    let cancelled = false;
    let unsubFirestore: (() => void) | null = null;

    const startSync = async () => {
      setSyncStatus('syncing');
      setSyncError(null);

      try {
        if (pushedForUidRef.current !== cloudUser.uid) {
          await pushLocalStateToCloud(cloudUser, latestStateRef.current);
          if (cancelled) return;
          pushedForUidRef.current = cloudUser.uid;
        }

        unsubFirestore = subscribeUserCloudState(
          cloudUser.uid,
          (patch) => {
            if (cancelled) return;
            if (patch.transactions !== undefined) {
              const sorted = [...patch.transactions].sort((a, b) =>
                `${b.date}_${b.createdAt}`.localeCompare(`${a.date}_${a.createdAt}`)
              );
              setTransactions(sorted);
              saveTransactions(sorted);
            }
            if (patch.budgets !== undefined) {
              setBudgets(patch.budgets);
              saveBudgets(patch.budgets);
            }
            if (patch.goals !== undefined) {
              setGoals(patch.goals);
              saveGoals(patch.goals);
            }
            if (patch.bills !== undefined) {
              setBills(patch.bills);
              saveBills(patch.bills);
            }
            if (patch.slef !== undefined) {
              setSlef(patch.slef);
              saveSlef(patch.slef);
            }
            if (patch.settingsPatch) {
              setSettings((prev) => {
                const next = { ...prev, ...patch.settingsPatch };
                saveSettings(next);
                return next;
              });
            }
            setSyncStatus('synced');
            setSyncError(null);
          },
          (msg) => {
            if (cancelled) return;
            setSyncStatus('error');
            setSyncError(msg);
          }
        );

        setSyncStatus('synced');
      } catch (err) {
        if (cancelled) return;
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : String(err));
      }
    };

    void startSync();

    return () => {
      cancelled = true;
      if (unsubFirestore) unsubFirestore();
    };
  }, [authReady, cloudUser]);

  const withCloudWrite = useCallback(
    (task: (uid: string) => Promise<void>) => {
      const uid = cloudUser?.uid;
      if (!uid) return;
      void task(uid).catch((err) => {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : String(err));
      });
    },
    [cloudUser]
  );

  const handleSignInGoogle = useCallback(async () => {
    try {
      const user = await signInWithGooglePopup();
      notify(
        settings.language === 'fr'
          ? 'Connecté'
          : settings.language === 'ar'
            ? 'تم تسجيل الدخول'
            : 'Signed in',
        user.email || user.displayName || 'Google'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user') || msg.includes('cancelled-popup-request')) {
        return;
      }
      setSyncStatus('error');
      setSyncError(msg);
      notify(
        settings.language === 'fr'
          ? 'Connexion impossible'
          : settings.language === 'ar'
            ? 'تعذر تسجيل الدخول'
            : 'Sign-in failed',
        msg,
        'info'
      );
    }
  }, [notify, settings.language]);

  const handleSignOut = useCallback(async () => {
    await signOutFromCloud();
    pushedForUidRef.current = null;
    setSyncStatus('local');
    setSyncError(null);
    notify(
      settings.language === 'fr'
        ? 'Déconnecté'
        : settings.language === 'ar'
          ? 'تم تسجيل الخروج'
          : 'Signed out',
      settings.language === 'fr'
        ? 'Les données restent disponibles localement.'
        : settings.language === 'ar'
          ? 'تبقى بياناتك محفوظة محلياً على هذا الجهاز.'
          : 'Your data stays saved locally on this device.',
      'info'
    );
  }, [notify, settings.language]);

  const handleSyncNow = useCallback(async () => {
    if (!cloudUser) return;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      await pushLocalStateToCloud(cloudUser, latestStateRef.current);
      setSyncStatus('synced');
      notify(
        settings.language === 'fr'
          ? 'Synchronisation réussie'
          : settings.language === 'ar'
            ? 'تمت المزامنة بنجاح'
            : 'Sync complete'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setSyncStatus('error');
      setSyncError(msg);
    }
  }, [cloudUser, notify, settings.language]);

  const updateSettings = useCallback(
    (patch: Partial<AppSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveSettings(next);
        if ('language' in patch || 'theme' in patch) {
          withCloudWrite((uid) => saveSettingsCloud(uid, next));
        }
        return next;
      });
    },
    [withCloudWrite]
  );

  // Quick helper to append a single transaction and sync it
  const appendTransaction = useCallback(
    (data: Omit<Transaction, 'id' | 'createdAt'>): Transaction => {
      const created: Transaction = {
        ...data,
        id: makeId('tx'),
        amount: Math.round(data.amount),
        isDemo: false,
        createdAt: new Date().toISOString(),
      };
      setTransactions((prev) => {
        const next = [created, ...prev];
        saveTransactions(next);
        return next;
      });
      withCloudWrite((uid) => upsertTransactionCloud(uid, created));
      return created;
    },
    [withCloudWrite]
  );

  // Transaction Handlers
  const handleOpenAddTransaction = (preset?: TransactionPreset) => {
    setEditingTx(null);
    setTxPreset(preset ?? null);
    setTxModalOpen(true);
  };

  const handleOpenEditTransaction = (tx: Transaction) => {
    setEditingTx(tx);
    setTxPreset(null);
    setTxModalOpen(true);
  };

  const handleSaveTransaction = (data: {
    id?: string;
    title: string;
    amount: number;
    type: TransactionType;
    category: string;
    date: string;
    description?: string;
  }) => {
    const lang = settings.language;
    if (data.id) {
      const prev = latestStateRef.current.transactions;
      let updatedTx: Transaction | null = null;
      const next = prev.map((t) => {
        if (t.id !== data.id) return t;
        updatedTx = {
          ...t,
          title: data.title,
          amount: Math.round(data.amount),
          type: data.type,
          category: data.category,
          date: data.date,
          description: data.description,
          isDemo: false,
        };
        return updatedTx;
      });
      latestStateRef.current.transactions = next;
      setTransactions(next);
      saveTransactions(next);
      if (updatedTx) {
        const txToSync = updatedTx;
        withCloudWrite((uid) => upsertTransactionCloud(uid, txToSync));
      }
      notify(
        lang === 'fr'
          ? 'Opération mise à jour'
          : lang === 'ar'
            ? 'تم تحديث المعاملة'
            : 'Transaction updated',
        `${data.title} · ${formatDZD(data.amount, { lang })}`
      );
    } else {
      appendTransaction({
        title: data.title,
        amount: Math.round(data.amount),
        type: data.type,
        category: data.category,
        date: data.date,
        description: data.description,
      });
      notify(
        data.type === 'income'
          ? lang === 'fr'
            ? 'Revenu enregistré'
            : lang === 'ar'
              ? 'تم تسجيل الدخل'
              : 'Income recorded'
          : lang === 'fr'
            ? 'Dépense enregistrée'
            : lang === 'ar'
              ? 'تم تسجيل المصروف'
              : 'Expense recorded',
        `${data.title} · ${formatDZD(data.amount, { lang })}`
      );
    }
  };

  const handleDeleteTransaction = (id: string) => {
    const prev = latestStateRef.current.transactions;
    const target = prev.find((t) => t.id === id);
    const next = prev.filter((t) => t.id !== id);
    latestStateRef.current.transactions = next;
    setTransactions(next);
    saveTransactions(next);
    if (target) {
      notify(
        settings.language === 'fr'
          ? 'Opération supprimée'
          : settings.language === 'ar'
            ? 'تم حذف المعاملة'
            : 'Transaction deleted',
        target.title,
        'info'
      );
    }
    withCloudWrite((uid) => deleteTransactionCloud(uid, id));
  };

  // Budget Handlers
  const handleSaveBudget = (data: {
    id?: string;
    category: string;
    limit: number;
    month: string;
  }) => {
    const lang = settings.language;
    const catLabel = translateCategory(data.category, lang);
    const prevBudgets = latestStateRef.current.budgets;
    let syncedBudget: Budget | null = null;
    let nextBudgets: Budget[];

    if (data.id) {
      nextBudgets = prevBudgets.map((b) => {
        if (b.id !== data.id) return b;
        syncedBudget = {
          ...b,
          category: data.category,
          limit: Math.round(data.limit),
          month: data.month,
          isDemo: false,
        };
        return syncedBudget;
      });
      notify(
        lang === 'fr'
          ? 'Budget mis à jour'
          : lang === 'ar'
            ? 'تم تحديث الميزانية'
            : 'Budget updated',
        `${catLabel} · ${formatDZD(data.limit, { lang })}`
      );
    } else {
      const existingSame = prevBudgets.find(
        (b) => b.category === data.category && b.month === data.month
      );
      if (existingSame) {
        nextBudgets = prevBudgets.map((b) => {
          if (b.id !== existingSame.id) return b;
          syncedBudget = { ...b, limit: Math.round(data.limit), isDemo: false };
          return syncedBudget;
        });
        notify(
          lang === 'fr'
            ? 'Budget mis à jour'
            : lang === 'ar'
              ? 'تم تحديث الميزانية'
              : 'Budget updated',
          `${catLabel} · ${formatDZD(data.limit, { lang })}`
        );
      } else {
        syncedBudget = {
          id: makeId('budget'),
          category: data.category,
          limit: Math.round(data.limit),
          month: data.month,
          isDemo: false,
        };
        nextBudgets = [syncedBudget, ...prevBudgets];
        notify(
          lang === 'fr'
            ? 'Budget créé'
            : lang === 'ar'
              ? 'تم إنشاء الميزانية'
              : 'Budget created',
          `${catLabel} · ${formatDZD(data.limit, { lang })}`
        );
      }
    }

    latestStateRef.current.budgets = nextBudgets;
    setBudgets(nextBudgets);
    saveBudgets(nextBudgets);

    if (syncedBudget) {
      const b = syncedBudget;
      withCloudWrite((uid) => upsertBudgetCloud(uid, b));
    }
  };

  const handleDeleteBudget = (id: string) => {
    const next = latestStateRef.current.budgets.filter((b) => b.id !== id);
    latestStateRef.current.budgets = next;
    setBudgets(next);
    saveBudgets(next);
    withCloudWrite((uid) => deleteBudgetCloud(uid, id));
    notify(
      settings.language === 'fr'
        ? 'Budget supprimé'
        : settings.language === 'ar'
          ? 'تم حذف الميزانية'
          : 'Budget deleted',
      undefined,
      'info'
    );
  };

  const handleApplyPayPlan = (
    allocations: { category: string; limit: number }[],
    month: string,
    options?: { recordPayAmount?: number }
  ) => {
    const lang = settings.language;
    const prevBudgets = latestStateRef.current.budgets;
    const removedIds = prevBudgets
      .filter((existing) => existing.month === month)
      .map((existing) => existing.id);
    const createdBudgets: Budget[] = allocations.map((a) => ({
      id: makeId('budget'),
      category: a.category,
      limit: Math.round(a.limit),
      month,
      isDemo: false,
    }));

    const withoutMonth = prevBudgets.filter((b) => b.month !== month);
    const nextBudgets = [...createdBudgets, ...withoutMonth];
    latestStateRef.current.budgets = nextBudgets;
    setBudgets(nextBudgets);
    saveBudgets(nextBudgets);

    withCloudWrite(async (uid) => {
      await Promise.all([
        ...removedIds.map((id) => deleteBudgetCloud(uid, id)),
        ...createdBudgets.map((b) => upsertBudgetCloud(uid, b)),
      ]);
    });

    if (options?.recordPayAmount && options.recordPayAmount > 0) {
      const today = new Date();
      const y = today.getFullYear();
      const m = String(today.getMonth() + 1).padStart(2, '0');
      const d = String(today.getDate()).padStart(2, '0');
      const isoDate = month === `${y}-${m}` ? `${y}-${m}-${d}` : `${month}-01`;

      appendTransaction({
        title: `Monthly Pay (${month})`,
        amount: Math.round(options.recordPayAmount),
        type: 'income',
        category: 'Salary',
        date: isoDate,
        description: 'Recorded via Algerian Pay Auto-Allocator',
      });
      notify(
        lang === 'fr'
          ? 'Salaire enregistré & budgets appliqués'
          : lang === 'ar'
            ? 'تم تسجيل الراتب وتطبيق الميزانيات'
            : 'Pay logged & budgets applied',
        formatDZD(options.recordPayAmount, { lang })
      );
    } else {
      notify(
        lang === 'fr'
          ? 'Budgets mensuels appliqués'
          : lang === 'ar'
            ? 'تم توزيع الميزانيات الشهرية'
            : 'Monthly budgets allocated',
        `${allocations.length} · ${month}`
      );
    }
  };

  // Savings Goal Handlers
  const handleSaveGoal = (data: {
    id?: string;
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string;
  }) => {
    const lang = settings.language;
    const prevGoals = latestStateRef.current.goals;
    let syncedGoal: SavingsGoal | null = null;
    let nextGoals: SavingsGoal[];
    if (data.id) {
      nextGoals = prevGoals.map((g) => {
        if (g.id !== data.id) return g;
        syncedGoal = {
          ...g,
          name: data.name,
          targetAmount: Math.round(data.targetAmount),
          currentAmount: Math.round(data.currentAmount),
          targetDate: data.targetDate,
          isDemo: false,
        };
        return syncedGoal;
      });
      notify(
        lang === 'fr'
          ? 'Objectif mis à jour'
          : lang === 'ar'
            ? 'تم تحديث الهدف'
            : 'Goal updated',
        data.name
      );
    } else {
      syncedGoal = {
        id: makeId('goal'),
        name: data.name,
        targetAmount: Math.round(data.targetAmount),
        currentAmount: Math.round(data.currentAmount),
        targetDate: data.targetDate,
        isDemo: false,
      };
      nextGoals = [syncedGoal, ...prevGoals];
      notify(
        lang === 'fr'
          ? 'Objectif créé'
          : lang === 'ar'
            ? 'تم إنشاء الهدف'
            : 'Savings goal created',
        data.name
      );
    }
    latestStateRef.current.goals = nextGoals;
    setGoals(nextGoals);
    saveGoals(nextGoals);
    if (syncedGoal) {
      const g = syncedGoal;
      withCloudWrite((uid) => upsertGoalCloud(uid, g));
    }
  };

  const handleContributeGoal = (goalId: string, amountToAdd: number) => {
    const lang = settings.language;
    const prevGoals = latestStateRef.current.goals;
    const target = prevGoals.find((g) => g.id === goalId);
    if (!target) return;
    const updatedGoal: SavingsGoal = {
      ...target,
      currentAmount: Math.round(target.currentAmount + amountToAdd),
      isDemo: false,
    };
    const nextGoals = prevGoals.map((g) => (g.id === goalId ? updatedGoal : g));
    latestStateRef.current.goals = nextGoals;
    setGoals(nextGoals);
    saveGoals(nextGoals);
    notify(
      lang === 'fr'
        ? 'Montant ajouté'
        : lang === 'ar'
          ? 'تمت إضافة المبلغ'
          : 'Funds added',
      `${formatDZD(amountToAdd, { lang })} · ${updatedGoal.name}`
    );
    withCloudWrite((uid) => upsertGoalCloud(uid, updatedGoal));
  };

  const handleDeleteGoal = (id: string) => {
    const next = latestStateRef.current.goals.filter((g) => g.id !== id);
    latestStateRef.current.goals = next;
    setGoals(next);
    saveGoals(next);
    withCloudWrite((uid) => deleteGoalCloud(uid, id));
    notify(
      settings.language === 'fr'
        ? 'Objectif supprimé'
        : settings.language === 'ar'
          ? 'تم حذف الهدف'
          : 'Savings goal deleted',
      undefined,
      'info'
    );
  };

  // Recurring Bills & Installment Handlers
  const handleSaveBill = (
    data: Omit<RecurringBill, 'id' | 'status'> & { id?: string }
  ) => {
    const lang = settings.language;
    const total = Math.max(0, Math.round(data.totalInstallments));
    const remaining =
      total === 0 ? 0 : Math.min(total, Math.max(0, Math.round(data.remainingInstallments)));

    const prevBills = latestStateRef.current.bills;
    let syncedBill: RecurringBill | null = null;
    let nextBills: RecurringBill[];
    if (data.id) {
      nextBills = prevBills.map((b) => {
        if (b.id !== data.id) return b;
        syncedBill = {
          ...b,
          name: data.name,
          amount: Math.round(data.amount),
          category: data.category,
          dueDate: data.dueDate,
          cadence: data.cadence,
          totalInstallments: total,
          remainingInstallments: remaining,
          notes: data.notes,
          status: total > 0 && remaining === 0 ? 'completed' : 'active',
        };
        return syncedBill;
      });
    } else {
      syncedBill = {
        id: makeId('bill'),
        name: data.name,
        amount: Math.round(data.amount),
        category: data.category,
        dueDate: data.dueDate,
        cadence: data.cadence,
        totalInstallments: total,
        remainingInstallments: remaining,
        notes: data.notes,
        status: total > 0 && remaining === 0 ? 'completed' : 'active',
      };
      nextBills = [syncedBill, ...prevBills];
    }
    latestStateRef.current.bills = nextBills;
    setBills(nextBills);
    saveBills(nextBills);

    if (syncedBill) {
      const billToSync = syncedBill;
      withCloudWrite((uid) => upsertBillCloud(uid, billToSync, 'create_or_edit'));
    }

    notify(
      lang === 'fr'
        ? data.id
          ? 'Facture mise à jour'
          : 'Facture ajoutée'
        : lang === 'ar'
          ? data.id
            ? 'تم تحديث الفاتورة'
            : 'تمت إضافة الفاتورة'
          : data.id
            ? 'Bill updated'
            : 'Bill added',
      `${data.name} · ${formatDZD(data.amount, { lang })}`
    );
  };

  const handleMarkBillPaid = (billOrId: RecurringBill | string) => {
    const targetBill =
      typeof billOrId === 'string'
        ? bills.find((b) => b.id === billOrId)
        : billOrId;
    if (!targetBill || targetBill.status === 'completed') return;

    const todayIso = toISODate(new Date());
    const { updatedBill, createdTransaction } = markBillAsPaid(targetBill, todayIso);

    setBills((prev) => {
      const next = prev.map((b) => (b.id === updatedBill.id ? updatedBill : b));
      saveBills(next);
      return next;
    });
    withCloudWrite((uid) => upsertBillCloud(uid, updatedBill, 'pay'));

    appendTransaction(createdTransaction);

    const lang = settings.language;
    notify(
      lang === 'fr'
        ? 'Paiement enregistré'
        : lang === 'ar'
          ? 'تم تسجيل الدفع'
          : 'Marked as paid',
      `${createdTransaction.title} · ${formatDZD(createdTransaction.amount, { lang })}`
    );
  };

  const handleDeleteBill = (id: string) => {
    setBills((prev) => {
      const next = prev.filter((b) => b.id !== id);
      saveBills(next);
      return next;
    });
    withCloudWrite((uid) => deleteBillCloud(uid, id));
    notify(
      settings.language === 'fr'
        ? 'Facture supprimée'
        : settings.language === 'ar'
          ? 'تم حذف الفاتورة'
          : 'Bill deleted',
      undefined,
      'info'
    );
  };

  // Slef (Lent & Borrowed) Handlers
  const handleSaveSlef = (
    item: Omit<SlefRecord, 'id' | 'status' | 'paidAmount'> & {
      id?: string;
      paidAmount?: number;
      alsoLogTx?: boolean;
    }
  ) => {
    const lang = settings.language;
    const total = Math.max(1, Math.round(item.amount));
    const paid = Math.min(total, Math.max(0, Math.round(item.paidAmount ?? 0)));
    const status = paid >= total ? 'settled' : 'open';

    const prevSlef = latestStateRef.current.slef;
    let syncedSlef: SlefRecord | null = null;
    let nextSlef: SlefRecord[];
    if (item.id) {
      nextSlef = prevSlef.map((s) => {
        if (s.id !== item.id) return s;
        syncedSlef = {
          ...s,
          person: item.person,
          direction: item.direction,
          amount: total,
          paidAmount: paid,
          date: item.date,
          dueDate: item.dueDate,
          note: item.note,
          status,
          settledDate: status === 'settled' ? s.settledDate || item.date : undefined,
        };
        return syncedSlef;
      });
    } else {
      syncedSlef = {
        id: makeId('slef'),
        person: item.person,
        direction: item.direction,
        amount: total,
        paidAmount: paid,
        date: item.date,
        dueDate: item.dueDate,
        note: item.note,
        status,
        settledDate: status === 'settled' ? item.date : undefined,
      };
      nextSlef = [syncedSlef, ...prevSlef];
    }
    latestStateRef.current.slef = nextSlef;
    setSlef(nextSlef);
    saveSlef(nextSlef);

    if (syncedSlef) {
      const recordToSync = syncedSlef;
      withCloudWrite((uid) => upsertSlefCloud(uid, recordToSync, 'create_or_edit'));
    }

    if (!item.id && item.alsoLogTx) {
      appendTransaction({
        title:
          item.direction === 'lent'
            ? lang === 'fr'
              ? `Prêt à ${item.person}`
              : lang === 'ar'
                ? `سلف إلى ${item.person}`
                : `Lent to ${item.person}`
            : lang === 'fr'
              ? `Emprunt de ${item.person}`
              : lang === 'ar'
                ? `استلاف من ${item.person}`
                : `Borrowed from ${item.person}`,
        amount: total,
        type: item.direction === 'lent' ? 'expense' : 'income',
        category: item.direction === 'lent' ? 'Debt & Installments' : 'Other Income',
        date: item.date,
        description: item.note,
      });
    }

    notify(
      lang === 'fr'
        ? item.id
          ? 'Slef mis à jour'
          : 'Slef enregistré'
        : lang === 'ar'
          ? item.id
            ? 'تم تحديث السلف'
            : 'تم تسجيل السلف'
          : item.id
            ? 'Slef updated'
            : 'Slef added',
      `${item.person} · ${formatDZD(total, { lang })}`
    );
  };

  const handleRepaySlef = (
    record: SlefRecord,
    amount: number,
    alsoLogTx: boolean
  ) => {
    const todayIso = toISODate(new Date());
    const updated = applySlefPayment(record, amount, todayIso);
    setSlef((prev) => {
      const next = prev.map((s) => (s.id === updated.id ? updated : s));
      saveSlef(next);
      return next;
    });
    withCloudWrite((uid) => upsertSlefCloud(uid, updated, 'repay'));

    const lang = settings.language;
    if (alsoLogTx && amount > 0) {
      appendTransaction({
        title:
          record.direction === 'lent'
            ? lang === 'fr'
              ? `Remboursement reçu (${record.person})`
              : lang === 'ar'
                ? `استرجاع سلف (${record.person})`
                : `Slef repaid by ${record.person}`
            : lang === 'fr'
              ? `Remboursement à ${record.person}`
              : lang === 'ar'
                ? `رد سلف إلى ${record.person}`
                : `Repaid ${record.person}`,
        amount: Math.round(amount),
        type: record.direction === 'lent' ? 'income' : 'expense',
        category: record.direction === 'lent' ? 'Other Income' : 'Debt & Installments',
        date: todayIso,
      });
    }

    notify(
      updated.status === 'settled'
        ? lang === 'fr'
          ? 'Slef soldé'
          : lang === 'ar'
            ? 'تمت تصفية السلف'
            : 'Slef settled'
        : lang === 'fr'
          ? 'Remboursement noté'
          : lang === 'ar'
            ? 'تم تسجيل الدفعة'
            : 'Repayment recorded',
      `${record.person} · ${formatDZD(amount, { lang })}`
    );
  };

  const handleDeleteSlef = (id: string) => {
    setSlef((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSlef(next);
      return next;
    });
    withCloudWrite((uid) => deleteSlefCloud(uid, id));
    notify(
      settings.language === 'fr'
        ? 'Slef supprimé'
        : settings.language === 'ar'
          ? 'تم حذف السلف'
          : 'Slef entry deleted',
      undefined,
      'info'
    );
  };

  // AI Plan Handler
  const handleApplyAiPlan = (selection: AiPlanApplySelection) => {
    const recatMap = new Map(
      selection.recategorizations.map((r) => [r.transactionId, r])
    );

    const txsToSync: Transaction[] = [];
    if (selection.transactionsToAdd.length > 0 || recatMap.size > 0) {
      const prevTxs = latestStateRef.current.transactions;
      const updated = prevTxs.map((tx) => {
        const recat = recatMap.get(tx.id);
        if (!recat) return tx;
        const modified = {
          ...tx,
          category: recat.newCategory,
          title: recat.cleanTitle ?? tx.title,
          isDemo: false,
        };
        txsToSync.push(modified);
        return modified;
      });
      const created: Transaction[] = selection.transactionsToAdd.map((item) => {
        const entry: Transaction = {
          id: makeId('tx'),
          title: item.title,
          amount: Math.round(item.amount),
          type: item.type,
          category: item.category,
          date: item.date,
          description: item.description,
          isDemo: false,
          createdAt: new Date().toISOString(),
        };
        txsToSync.push(entry);
        return entry;
      });
      const nextTxs = [...created, ...updated];
      latestStateRef.current.transactions = nextTxs;
      setTransactions(nextTxs);
      saveTransactions(nextTxs);
    }

    const budgetsToSync: Budget[] = [];
    if (selection.budgetsToSet.length > 0) {
      const nextBudgets = [...latestStateRef.current.budgets];
      for (const b of selection.budgetsToSet) {
        const idx = nextBudgets.findIndex(
          (existing) => existing.category === b.category && existing.month === b.month
        );
        if (idx >= 0) {
          nextBudgets[idx] = { ...nextBudgets[idx], limit: Math.round(b.limit), isDemo: false };
          budgetsToSync.push(nextBudgets[idx]);
        } else {
          const createdBudget: Budget = {
            id: makeId('budget'),
            category: b.category,
            limit: Math.round(b.limit),
            month: b.month,
            isDemo: false,
          };
          nextBudgets.unshift(createdBudget);
          budgetsToSync.push(createdBudget);
        }
      }
      latestStateRef.current.budgets = nextBudgets;
      setBudgets(nextBudgets);
      saveBudgets(nextBudgets);
    }

    const goalsToSync: SavingsGoal[] = [];
    if (selection.goalsToAdd.length > 0) {
      const created: SavingsGoal[] = selection.goalsToAdd.map((g) => ({
        id: makeId('goal'),
        name: g.name,
        targetAmount: Math.round(g.targetAmount),
        currentAmount: Math.round(g.currentAmount),
        targetDate: g.targetDate,
        isDemo: false,
      }));
      goalsToSync.push(...created);
      const nextGoals = [...created, ...latestStateRef.current.goals];
      latestStateRef.current.goals = nextGoals;
      setGoals(nextGoals);
      saveGoals(nextGoals);
    }

    withCloudWrite(async (uid) => {
      await Promise.all([
        ...txsToSync.map((tx) => upsertTransactionCloud(uid, tx)),
        ...budgetsToSync.map((b) => upsertBudgetCloud(uid, b)),
        ...goalsToSync.map((g) => upsertGoalCloud(uid, g)),
      ]);
    });

    const appliedCount =
      selection.transactionsToAdd.length +
      selection.recategorizations.length +
      selection.budgetsToSet.length +
      selection.goalsToAdd.length;

    notify(
      settings.language === 'fr'
        ? 'Organisation IA appliquée'
        : settings.language === 'ar'
          ? 'تم تطبيق التنظيم الذكي'
          : 'AI organization applied',
      `${appliedCount} ${settings.language === 'fr' ? 'éléments' : settings.language === 'ar' ? 'عناصر' : 'items'}`
    );
  };

  // Reset / Clear Handlers
  const handleResetDemoData = () => {
    const fresh = resetToDemoState(settings);
    setTransactions(fresh.transactions);
    setBudgets(fresh.budgets);
    setGoals(fresh.goals);
    setBills(fresh.bills);
    setSlef(fresh.slef);
    withCloudWrite(async (uid) => {
      await clearAllCloudData(uid);
      if (cloudUser) {
        await pushLocalStateToCloud(cloudUser, fresh);
      }
    });
    notify(
      settings.language === 'fr'
        ? 'Données démo restaurées'
        : settings.language === 'ar'
          ? 'تمت استعادة البيانات التجريبية'
          : 'Demo data restored',
      settings.language === 'fr'
        ? 'Jeu d’exemple algérien DZD rechargé.'
        : settings.language === 'ar'
          ? 'تم تحميل الأمثلة الجزائرية بالدينار.'
          : 'Loaded default Algerian DZD sample dataset.'
    );
  };

  const handleClearAllData = () => {
    const cleared = clearAllDataState(settings);
    saveAllocatorProfile(DEFAULT_ALLOCATOR_PROFILE);
    setTransactions(cleared.transactions);
    setBudgets(cleared.budgets);
    setGoals(cleared.goals);
    setBills(cleared.bills);
    setSlef(cleared.slef);
    withCloudWrite((uid) => clearAllCloudData(uid));
    notify(
      settings.language === 'fr'
        ? 'Données effacées'
        : settings.language === 'ar'
          ? 'تم مسح جميع السجلات'
          : 'All records cleared',
      settings.language === 'fr'
        ? 'Journal réinitialisé à zéro.'
        : settings.language === 'ar'
          ? 'تم بدء سجل فارغ جديد.'
          : 'Started with a clean ledger.',
      'info'
    );
  };

  const hasDemoData =
    transactions.some((t) => t.isDemo) ||
    budgets.some((b) => b.isDemo) ||
    goals.some((g) => g.isDemo);

  const ledgerBalance = useMemo(() => {
    let total = 0;
    for (const tx of transactions) {
      total += tx.type === 'income' ? Math.round(tx.amount) : -Math.round(tx.amount);
    }
    return total;
  }, [transactions]);

  const cloudUserSummary: CloudUserSummary | null = cloudUser
    ? {
        email: cloudUser.email || cloudUser.displayName || 'Google',
        syncState: syncStatus,
      }
    : null;

  return (
    <>
      <AppShell
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        language={settings.language}
        onChangeLanguage={(language) => updateSettings({ language })}
        showBalances={settings.showBalances}
        onToggleBalances={() =>
          updateSettings({ showBalances: !settings.showBalances })
        }
        theme={settings.theme}
        onToggleTheme={() =>
          updateSettings({
            theme: settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        onOpenAddTransaction={() => handleOpenAddTransaction()}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        hasDemoData={hasDemoData}
        showDemoBadge={settings.showDemoBadge}
        cloudUser={cloudUserSummary}
      >
        {activeSection === 'overview' && (
          <OverviewView
            transactions={transactions}
            budgets={budgets}
            goals={goals}
            bills={bills}
            slef={slef}
            settings={settings}
            onToggleBalances={() =>
              updateSettings({ showBalances: !settings.showBalances })
            }
            onOpenAddTransaction={handleOpenAddTransaction}
            onEditTransaction={handleOpenEditTransaction}
            onNavigate={setActiveSection}
            onMarkBillPaid={handleMarkBillPaid}
            onApplyPayPlan={handleApplyPayPlan}
          />
        )}

        {activeSection === 'transactions' && (
          <TransactionsView
            transactions={transactions}
            settings={settings}
            onOpenAdd={() => handleOpenAddTransaction()}
            onEdit={handleOpenEditTransaction}
            onDelete={handleDeleteTransaction}
          />
        )}

        {activeSection === 'obligations' && (
          <ObligationsView
            bills={bills}
            slef={slef}
            ledgerBalance={ledgerBalance}
            settings={settings}
            onSaveBill={handleSaveBill}
            onMarkBillPaid={handleMarkBillPaid}
            onDeleteBill={handleDeleteBill}
            onSaveSlef={handleSaveSlef}
            onRepaySlef={handleRepaySlef}
            onDeleteSlef={handleDeleteSlef}
          />
        )}

        {activeSection === 'analytics' && (
          <AnalyticsView
            transactions={transactions}
            settings={settings}
            onOpenAddTransaction={() => handleOpenAddTransaction()}
          />
        )}

        {activeSection === 'budgets' && (
          <BudgetsView
            budgets={budgets}
            transactions={transactions}
            settings={settings}
            onSaveBudget={handleSaveBudget}
            onDeleteBudget={handleDeleteBudget}
            onApplyPayPlan={handleApplyPayPlan}
          />
        )}

        {activeSection === 'goals' && (
          <GoalsView
            goals={goals}
            settings={settings}
            onSaveGoal={handleSaveGoal}
            onContributeGoal={handleContributeGoal}
            onDeleteGoal={handleDeleteGoal}
          />
        )}

        {activeSection === 'assistant' && (
          <AssistantView
            transactions={transactions}
            budgets={budgets}
            goals={goals}
            settings={settings}
            onApplyAiPlan={handleApplyAiPlan}
          />
        )}

        {activeSection === 'settings' && (
          <SettingsView
            settings={settings}
            transactions={transactions}
            budgets={budgets}
            goals={goals}
            billsCount={bills.length}
            slefCount={slef.length}
            cloudUser={cloudUser}
            syncStatus={syncStatus}
            syncError={syncError}
            onSignInGoogle={() => void handleSignInGoogle()}
            onSignOut={() => void handleSignOut()}
            onSyncNow={() => void handleSyncNow()}
            onUpdateSettings={updateSettings}
            onResetDemoData={handleResetDemoData}
            onClearAllData={handleClearAllData}
            onNotify={(title, desc) => notify(title, desc, 'success')}
          />
        )}
      </AppShell>

      <TransactionModal
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setTxPreset(null);
        }}
        initialTransaction={editingTx}
        initialPreset={txPreset}
        language={settings.language}
        onSave={handleSaveTransaction}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        settings={settings}
        transactions={transactions}
        onNavigate={setActiveSection}
        onOpenAddTransaction={() => handleOpenAddTransaction()}
        onEditTransaction={handleOpenEditTransaction}
        onToggleBalances={() =>
          updateSettings({ showBalances: !settings.showBalances })
        }
        onToggleTheme={() =>
          updateSettings({
            theme: settings.theme === 'dark' ? 'light' : 'dark',
          })
        }
        onChangeLanguage={(language) => updateSettings({ language })}
      />

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
