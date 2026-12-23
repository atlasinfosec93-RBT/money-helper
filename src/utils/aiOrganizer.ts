import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type Budget,
  type SavingsGoal,
  type Transaction,
  type TransactionType,
} from '../types/finance';
import { calculateBudgetStatuses, calculateCategoryBreakdown, calculateNetBalance } from './calculations';

export interface ProposedTransactionItem {
  key: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  date: string;
  description?: string;
}

export interface ProposedRecategorizationItem {
  key: string;
  transactionId: string;
  currentTitle: string;
  currentCategory: string;
  newCategory: string;
  cleanTitle?: string;
  reason: string;
}

export interface ProposedBudgetItem {
  key: string;
  category: string;
  limit: number;
  month: string;
  reason: string;
}

export interface ProposedGoalItem {
  key: string;
  name: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  reason: string;
}

export interface NormalizedOrganizerPlan {
  summary: string;
  transactionsToAdd: ProposedTransactionItem[];
  recategorizations: ProposedRecategorizationItem[];
  budgetsToSet: ProposedBudgetItem[];
  goalsToAdd: ProposedGoalItem[];
}

export interface CompactLedgerContext {
  currentMonth: string;
  totalBalance: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  topCategories: Array<{ category: string; amount: number; sharePct: number }>;
  recentTransactions: Array<{
    id: string;
    title: string;
    amount: number;
    type: TransactionType;
    category: string;
    date: string;
  }>;
  budgets: Array<{
    category: string;
    limit: number;
    spent: number;
    month: string;
  }>;
  goals: Array<{
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string;
  }>;
}

function isValidIncomeCategory(cat: string): boolean {
  return (INCOME_CATEGORIES as readonly string[]).includes(cat);
}

function isValidExpenseCategory(cat: string): boolean {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(cat);
}

export function sanitizeCategoryForType(
  rawCategory: unknown,
  type: TransactionType
): string {
  const cat = typeof rawCategory === 'string' ? rawCategory.trim() : '';
  if (type === 'income') {
    return isValidIncomeCategory(cat) ? cat : 'Other Income';
  }
  return isValidExpenseCategory(cat) ? cat : 'Other Expense';
}

export function sanitizeIsoDate(raw: unknown, fallbackDate: string): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallbackDate;
}

export function sanitizeYearMonth(raw: unknown, fallbackMonth: string): string {
  if (typeof raw === 'string' && /^\d{4}-\d{2}$/.test(raw.trim())) {
    return raw.trim();
  }
  return fallbackMonth;
}

export function buildCompactLedgerContext(
  transactions: Transaction[],
  budgets: Budget[],
  goals: SavingsGoal[],
  currentMonth: string
): CompactLedgerContext {
  const totalBalance = calculateNetBalance(transactions);
  let monthlyIncome = 0;
  let monthlyExpenses = 0;

  const monthTx = transactions.filter((tx) => tx.date.startsWith(currentMonth));
  for (const tx of monthTx) {
    if (tx.type === 'income') monthlyIncome += tx.amount;
    else monthlyExpenses += tx.amount;
  }

  const breakdown = calculateCategoryBreakdown(monthTx).slice(0, 6);
  const budgetStatuses = calculateBudgetStatuses(budgets, transactions, currentMonth);

  const sortedRecent = [...transactions]
    .sort((a, b) => (b.date !== a.date ? b.date.localeCompare(a.date) : b.createdAt.localeCompare(a.createdAt)))
    .slice(0, 30)
    .map((tx) => ({
      id: tx.id,
      title: tx.title,
      amount: tx.amount,
      type: tx.type,
      category: tx.category,
      date: tx.date,
    }));

  return {
    currentMonth,
    totalBalance,
    monthlyIncome,
    monthlyExpenses,
    topCategories: breakdown.map((b) => ({
      category: b.category,
      amount: b.amount,
      sharePct: Math.round(b.percentage),
    })),
    recentTransactions: sortedRecent,
    budgets: budgetStatuses.map((b) => ({
      category: b.budget.category,
      limit: b.budget.limit,
      spent: b.spent,
      month: b.budget.month,
    })),
    goals: goals.slice(0, 10).map((g) => ({
      name: g.name,
      targetAmount: g.targetAmount,
      currentAmount: g.currentAmount,
      targetDate: g.targetDate,
    })),
  };
}

export function normalizeOrganizerPlan(
  rawPlan: unknown,
  existingTransactions: Transaction[],
  defaultDate: string,
  defaultMonth: string
): NormalizedOrganizerPlan {
  const empty: NormalizedOrganizerPlan = {
    summary: '',
    transactionsToAdd: [],
    recategorizations: [],
    budgetsToSet: [],
    goalsToAdd: [],
  };

  if (!rawPlan || typeof rawPlan !== 'object') {
    return empty;
  }

  const obj = rawPlan as Record<string, unknown>;
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';

  const txMap = new Map(existingTransactions.map((t) => [t.id, t]));

  const transactionsToAdd: ProposedTransactionItem[] = Array.isArray(obj.transactionsToAdd)
    ? obj.transactionsToAdd
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => {
          const type: TransactionType = item.type === 'income' ? 'income' : 'expense';
          const amount = Math.round(Number(item.amount));
          const title = typeof item.title === 'string' ? item.title.trim().slice(0, 90) : '';
          return {
            key: `tx-${idx}`,
            title,
            amount,
            type,
            category: sanitizeCategoryForType(item.category, type),
            date: sanitizeIsoDate(item.date, defaultDate),
            description:
              typeof item.description === 'string' && item.description.trim()
                ? item.description.trim().slice(0, 180)
                : undefined,
          };
        })
        .filter((item) => item.title.length > 0 && Number.isFinite(item.amount) && item.amount > 0)
    : [];

  const recategorizations: ProposedRecategorizationItem[] = Array.isArray(obj.recategorizations)
    ? obj.recategorizations
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx): ProposedRecategorizationItem | null => {
          const txId = typeof item.transactionId === 'string' ? item.transactionId.trim() : '';
          const existing = txMap.get(txId);
          if (!existing) return null;
          const nextCat = sanitizeCategoryForType(item.newCategory, existing.type);
          const cleanTitle =
            typeof item.cleanTitle === 'string' && item.cleanTitle.trim()
              ? item.cleanTitle.trim().slice(0, 90)
              : undefined;
          const titleChanged = Boolean(cleanTitle && cleanTitle !== existing.title);
          const catChanged = nextCat !== existing.category;
          if (!titleChanged && !catChanged) return null;
          return {
            key: `recat-${idx}-${txId}`,
            transactionId: txId,
            currentTitle: existing.title,
            currentCategory: existing.category,
            newCategory: nextCat,
            cleanTitle: titleChanged ? cleanTitle : undefined,
            reason: typeof item.reason === 'string' ? item.reason.trim().slice(0, 160) : '',
          };
        })
        .filter((item): item is ProposedRecategorizationItem => item !== null)
    : [];

  const budgetsToSet: ProposedBudgetItem[] = Array.isArray(obj.budgetsToSet)
    ? obj.budgetsToSet
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => ({
          key: `budget-${idx}`,
          category: sanitizeCategoryForType(item.category, 'expense'),
          limit: Math.round(Number(item.limit)),
          month: sanitizeYearMonth(item.month, defaultMonth),
          reason: typeof item.reason === 'string' ? item.reason.trim().slice(0, 160) : '',
        }))
        .filter((item) => Number.isFinite(item.limit) && item.limit > 0)
    : [];

  const goalsToAdd: ProposedGoalItem[] = Array.isArray(obj.goalsToAdd)
    ? obj.goalsToAdd
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item, idx) => {
          const targetAmount = Math.round(Number(item.targetAmount));
          const currentAmount = Math.max(0, Math.round(Number(item.currentAmount) || 0));
          const name = typeof item.name === 'string' ? item.name.trim().slice(0, 80) : '';
          return {
            key: `goal-${idx}`,
            name,
            targetAmount,
            currentAmount: Math.min(currentAmount, targetAmount),
            targetDate: sanitizeIsoDate(item.targetDate, defaultDate),
            reason: typeof item.reason === 'string' ? item.reason.trim().slice(0, 160) : '',
          };
        })
        .filter((item) => item.name.length > 0 && Number.isFinite(item.targetAmount) && item.targetAmount > 0)
    : [];

  return {
    summary,
    transactionsToAdd,
    recategorizations,
    budgetsToSet,
    goalsToAdd,
  };
}
