import {
  createDemoBudgets,
  createDemoGoals,
  createDemoTransactions,
  DEFAULT_SETTINGS,
} from '../data/seedData';
import type {
  AppSettings,
  Budget,
  RecurringBill,
  SavingsGoal,
  SlefRecord,
  Transaction,
} from '../types/finance';

const STORAGE_KEYS = {
  INITIALIZED: 'dzd_finance_v3_initialized',
  TRANSACTIONS: 'dzd_finance_v3_transactions',
  BUDGETS: 'dzd_finance_v3_budgets',
  GOALS: 'dzd_finance_v3_goals',
  BILLS: 'dzd_finance_v3_bills',
  SLEF: 'dzd_finance_v3_slef',
  SETTINGS: 'dzd_finance_v3_settings',
} as const;

export interface PersistedState {
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  bills: RecurringBill[];
  slef: SlefRecord[];
  settings: AppSettings;
}

function safeGetItem(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota or iframe access restrictions gracefully
  }
}

function safeReadArray<T>(key: string): T[] {
  try {
    const raw = safeGetItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function safeReadObject<T>(key: string): Partial<T> | null {
  try {
    const raw = safeGetItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return null;
    }
    return parsed as Partial<T>;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): void {
  try {
    safeSetItem(key, JSON.stringify(value));
  } catch {
    // Ignore serialization or storage errors gracefully
  }
}

export function loadPersistedState(): PersistedState {
  const initialized = safeGetItem(STORAGE_KEYS.INITIALIZED);

  if (!initialized) {
    const fresh: PersistedState = {
      transactions: [],
      budgets: [],
      goals: [],
      bills: [],
      slef: [],
      settings: DEFAULT_SETTINGS,
    };
    saveTransactions(fresh.transactions);
    saveBudgets(fresh.budgets);
    saveGoals(fresh.goals);
    saveBills(fresh.bills);
    saveSlef(fresh.slef);
    saveSettings(fresh.settings);
    safeSetItem(STORAGE_KEYS.INITIALIZED, '1');
    return fresh;
  }

  const transactions = safeReadArray<Transaction>(STORAGE_KEYS.TRANSACTIONS);
  const budgets = safeReadArray<Budget>(STORAGE_KEYS.BUDGETS);
  const goals = safeReadArray<SavingsGoal>(STORAGE_KEYS.GOALS);
  const bills = safeReadArray<RecurringBill>(STORAGE_KEYS.BILLS);
  const slef = safeReadArray<SlefRecord>(STORAGE_KEYS.SLEF);
  const savedSettings = safeReadObject<AppSettings>(STORAGE_KEYS.SETTINGS);
  const validLang =
    savedSettings?.language === 'fr' || savedSettings?.language === 'ar'
      ? savedSettings.language
      : 'en';
  const validTheme =
    savedSettings?.theme === 'light' || savedSettings?.theme === 'dark'
      ? savedSettings.theme
      : DEFAULT_SETTINGS.theme;
  const settings: AppSettings = {
    ...DEFAULT_SETTINGS,
    ...(savedSettings ?? {}),
    language: validLang,
    theme: validTheme,
  };

  return { transactions, budgets, goals, bills, slef, settings };
}

export function saveTransactions(transactions: Transaction[]): void {
  safeWriteJson(STORAGE_KEYS.TRANSACTIONS, transactions);
}

export function saveBudgets(budgets: Budget[]): void {
  safeWriteJson(STORAGE_KEYS.BUDGETS, budgets);
}

export function saveGoals(goals: SavingsGoal[]): void {
  safeWriteJson(STORAGE_KEYS.GOALS, goals);
}

export function saveBills(bills: RecurringBill[]): void {
  safeWriteJson(STORAGE_KEYS.BILLS, bills);
}

export function saveSlef(slef: SlefRecord[]): void {
  safeWriteJson(STORAGE_KEYS.SLEF, slef);
}

export function saveSettings(settings: AppSettings): void {
  safeWriteJson(STORAGE_KEYS.SETTINGS, settings);
}

export function resetToDemoState(currentSettings?: AppSettings): PersistedState {
  const fresh: PersistedState = {
    transactions: createDemoTransactions(),
    budgets: createDemoBudgets(),
    goals: createDemoGoals(),
    bills: [],
    slef: [],
    settings: currentSettings ?? DEFAULT_SETTINGS,
  };
  saveTransactions(fresh.transactions);
  saveBudgets(fresh.budgets);
  saveGoals(fresh.goals);
  saveBills(fresh.bills);
  saveSlef(fresh.slef);
  saveSettings(fresh.settings);
  safeSetItem(STORAGE_KEYS.INITIALIZED, '1');
  return fresh;
}

export function clearAllDataState(currentSettings: AppSettings): PersistedState {
  const empty: PersistedState = {
    transactions: [],
    budgets: [],
    goals: [],
    bills: [],
    slef: [],
    settings: currentSettings,
  };
  saveTransactions([]);
  saveBudgets([]);
  saveGoals([]);
  saveBills([]);
  saveSlef([]);
  saveSettings(currentSettings);
  safeSetItem(STORAGE_KEYS.INITIALIZED, '1');
  return empty;
}
