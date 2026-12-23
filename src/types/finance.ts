export type TransactionType = 'income' | 'expense';

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Business',
  'Investments',
  'Family & Gifts',
  'Other Income',
] as const;

export const EXPENSE_CATEGORIES = [
  'Food & Groceries',
  'Gas & Electricity',
  'Debt & Installments',
  'Utilities & Telecom',
  'Transport & Fuel',
  'Dining & Café',
  'Healthcare',
  'Shopping',
  'Education',
  'Entertainment',
  'Housing & Rent',
  'Other Expense',
] as const;

export type IncomeCategory = (typeof INCOME_CATEGORIES)[number];
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
export type TransactionCategory = IncomeCategory | ExpenseCategory;

export interface Transaction {
  id: string;
  title: string;
  amount: number; // Always positive integer DZD units
  type: TransactionType;
  category: string;
  date: string; // YYYY-MM-DD
  description?: string;
  isDemo?: boolean;
  createdAt: string; // ISO timestamp
}

export interface Budget {
  id: string;
  category: string;
  limit: number; // Integer DZD units
  month: string; // YYYY-MM
  isDemo?: boolean;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number; // Integer DZD units
  currentAmount: number; // Integer DZD units
  targetDate: string; // YYYY-MM-DD
  isDemo?: boolean;
}

export type BillCadence = 'monthly' | 'bimonthly' | 'quarterly' | 'once';

export interface RecurringBill {
  id: string;
  name: string;
  amount: number; // Integer DZD
  category: string;
  dueDate: string; // YYYY-MM-DD
  cadence: BillCadence;
  totalInstallments: number; // 0 = continuous bill, > 0 = tracked installment count (e.g. 12)
  remainingInstallments: number;
  lastPaidDate?: string;
  notes?: string;
  status: 'active' | 'completed';
}

export type SlefDirection = 'lent' | 'borrowed';

export interface SlefRecord {
  id: string;
  person: string;
  direction: SlefDirection;
  amount: number; // Original principal DZD
  paidAmount: number; // Repaid so far DZD
  date: string; // YYYY-MM-DD
  dueDate?: string;
  note?: string;
  status: 'open' | 'settled';
  settledDate?: string;
}

export type AppLanguage = 'en' | 'fr' | 'ar';

export interface AppSettings {
  theme: 'dark' | 'light';
  language: AppLanguage;
  currencyStyle: 'suffix' | 'prefix';
  showBalances: boolean;
  defaultOverviewMode: 'monthly' | 'weekly';
  showDemoBadge: boolean;
}

export type NavSection =
  | 'overview'
  | 'transactions'
  | 'obligations'
  | 'analytics'
  | 'budgets'
  | 'goals'
  | 'assistant'
  | 'settings';

export type DateRangePreset =
  | 'this_month'
  | 'last_month'
  | 'last_7_days'
  | 'last_30_days'
  | 'last_90_days'
  | 'all_time';

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant: 'success' | 'error' | 'info';
}
