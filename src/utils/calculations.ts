import type {
  AppLanguage,
  Budget,
  DateRangePreset,
  SavingsGoal,
  Transaction,
  TransactionType,
} from '../types/finance';
import { formatDZD, formatMonthLabel, formatShortDate, toISODate, toYearMonth } from './formatters';
import { translateCategory } from './i18n';

export interface SummaryMetrics {
  totalBalance: number;
  periodIncome: number;
  periodExpenses: number;
  periodSavings: number;
  savingsRate: number; // Percentage 0..100 (can be negative if expenses > income)
  transactionCount: number;
}

export interface CategoryBreakdownItem {
  category: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface MonthlyTrendPoint {
  month: string; // YYYY-MM
  label: string;
  income: number;
  expenses: number;
  savings: number;
}

export interface DailyPatternPoint {
  date: string; // YYYY-MM-DD
  label: string;
  income: number;
  expenses: number;
}

export interface BudgetStatus {
  budget: Budget;
  spent: number;
  remaining: number;
  utilization: number; // Percentage 0..Infinity
  state: 'on_track' | 'warning' | 'exceeded';
}

export interface GoalStatus {
  goal: SavingsGoal;
  percentage: number;
  remaining: number;
  isCompleted: boolean;
}

export interface TransactionFilterOptions {
  search?: string;
  type?: 'all' | TransactionType;
  category?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: 'date' | 'amount';
  sortDir?: 'asc' | 'desc';
}

export interface FinancialInsight {
  id: string;
  tone: 'positive' | 'warning' | 'critical' | 'neutral';
  title: string;
  detail: string;
}

function addDays(date: Date, delta: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + delta);
  return copy;
}

export function getDateRangeBounds(
  preset: DateRangePreset,
  referenceDate: Date = new Date()
): { from: string | null; to: string | null } {
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  switch (preset) {
    case 'this_month': {
      const start = new Date(ref.getFullYear(), ref.getMonth(), 1);
      const end = new Date(ref.getFullYear(), ref.getMonth() + 1, 0);
      return { from: toISODate(start), to: toISODate(end) };
    }
    case 'last_month': {
      const start = new Date(ref.getFullYear(), ref.getMonth() - 1, 1);
      const end = new Date(ref.getFullYear(), ref.getMonth(), 0);
      return { from: toISODate(start), to: toISODate(end) };
    }
    case 'last_7_days': {
      return { from: toISODate(addDays(ref, -6)), to: toISODate(ref) };
    }
    case 'last_30_days': {
      return { from: toISODate(addDays(ref, -29)), to: toISODate(ref) };
    }
    case 'last_90_days': {
      return { from: toISODate(addDays(ref, -89)), to: toISODate(ref) };
    }
    case 'all_time':
    default:
      return { from: null, to: null };
  }
}

export function filterTransactionsByRange(
  transactions: Transaction[],
  preset: DateRangePreset,
  referenceDate: Date = new Date()
): Transaction[] {
  const { from, to } = getDateRangeBounds(preset, referenceDate);
  if (!from && !to) return transactions;
  return transactions.filter((t) => {
    if (from && t.date < from) return false;
    if (to && t.date > to) return false;
    return true;
  });
}

export function filterAndSortTransactions(
  transactions: Transaction[],
  options: TransactionFilterOptions
): Transaction[] {
  const {
    search = '',
    type = 'all',
    category = 'all',
    dateFrom = '',
    dateTo = '',
    sortBy = 'date',
    sortDir = 'desc',
  } = options;

  const query = search.trim().toLowerCase();

  const filtered = transactions.filter((t) => {
    if (type !== 'all' && t.type !== type) return false;
    if (category !== 'all' && t.category !== category) return false;
    if (dateFrom && t.date < dateFrom) return false;
    if (dateTo && t.date > dateTo) return false;
    if (query) {
      const hay = `${t.title} ${t.category} ${t.description ?? ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  });

  return [...filtered].sort((a, b) => {
    let cmp = 0;
    if (sortBy === 'amount') {
      cmp = a.amount - b.amount;
    } else {
      cmp = a.date.localeCompare(b.date);
      if (cmp === 0) {
        cmp = a.createdAt.localeCompare(b.createdAt);
      }
    }
    return sortDir === 'asc' ? cmp : -cmp;
  });
}

export function calculateNetBalance(transactions: Transaction[]): number {
  let net = 0;
  for (const t of transactions) {
    const amt = Math.round(t.amount);
    if (t.type === 'income') {
      net += amt;
    } else {
      net -= amt;
    }
  }
  return net;
}

export function calculateSummaryMetrics(
  allTransactions: Transaction[],
  periodTransactions: Transaction[]
): SummaryMetrics {
  const totalBalance = calculateNetBalance(allTransactions);

  let periodIncome = 0;
  let periodExpenses = 0;

  for (const t of periodTransactions) {
    const amt = Math.round(t.amount);
    if (t.type === 'income') {
      periodIncome += amt;
    } else {
      periodExpenses += amt;
    }
  }

  const periodSavings = periodIncome - periodExpenses;
  const savingsRate =
    periodIncome > 0
      ? Math.round((periodSavings / periodIncome) * 1000) / 10
      : 0;

  return {
    totalBalance,
    periodIncome,
    periodExpenses,
    periodSavings,
    savingsRate,
    transactionCount: periodTransactions.length,
  };
}

export function calculateCategoryBreakdown(
  transactions: Transaction[],
  type: TransactionType = 'expense'
): CategoryBreakdownItem[] {
  const map = new Map<string, { amount: number; count: number }>();
  let total = 0;

  for (const t of transactions) {
    if (t.type !== type) continue;
    const amt = Math.round(t.amount);
    total += amt;
    const prev = map.get(t.category) ?? { amount: 0, count: 0 };
    map.set(t.category, { amount: prev.amount + amt, count: prev.count + 1 });
  }

  return Array.from(map.entries())
    .map(([category, data]) => ({
      category,
      amount: data.amount,
      count: data.count,
      percentage: total > 0 ? Math.round((data.amount / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);
}

export function calculateMonthlySeries(
  transactions: Transaction[],
  referenceDate: Date = new Date(),
  monthsCount: number = 6,
  lang: AppLanguage = 'en'
): MonthlyTrendPoint[] {
  const months: string[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth() - i, 1);
    months.push(toYearMonth(d));
  }

  const totals = new Map<string, { income: number; expenses: number }>();
  for (const m of months) {
    totals.set(m, { income: 0, expenses: 0 });
  }

  for (const t of transactions) {
    const m = t.date.slice(0, 7);
    const bucket = totals.get(m);
    if (!bucket) continue;
    const amt = Math.round(t.amount);
    if (t.type === 'income') {
      bucket.income += amt;
    } else {
      bucket.expenses += amt;
    }
  }

  return months.map((m) => {
    const bucket = totals.get(m)!;
    return {
      month: m,
      label: formatMonthLabel(m, lang).split(' ')[0],
      income: bucket.income,
      expenses: bucket.expenses,
      savings: bucket.income - bucket.expenses,
    };
  });
}

export function calculateDailySeries(
  transactions: Transaction[],
  referenceDate: Date = new Date(),
  daysCount: number = 14,
  lang: AppLanguage = 'en'
): DailyPatternPoint[] {
  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const days: string[] = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    days.push(toISODate(addDays(ref, -i)));
  }

  const totals = new Map<string, { income: number; expenses: number }>();
  for (const d of days) {
    totals.set(d, { income: 0, expenses: 0 });
  }

  for (const t of transactions) {
    const bucket = totals.get(t.date);
    if (!bucket) continue;
    const amt = Math.round(t.amount);
    if (t.type === 'income') {
      bucket.income += amt;
    } else {
      bucket.expenses += amt;
    }
  }

  return days.map((d) => {
    const bucket = totals.get(d)!;
    return {
      date: d,
      label: formatShortDate(d, lang),
      income: bucket.income,
      expenses: bucket.expenses,
    };
  });
}

export function calculateAverageDailySpending(
  transactions: Transaction[],
  daysCount: number
): number {
  if (daysCount <= 0) return 0;
  let totalExpenses = 0;
  for (const t of transactions) {
    if (t.type === 'expense') {
      totalExpenses += Math.round(t.amount);
    }
  }
  return Math.round(totalExpenses / daysCount);
}

export function calculateBudgetStatuses(
  budgets: Budget[],
  transactions: Transaction[],
  targetMonth: string
): BudgetStatus[] {
  const spentByCategory = new Map<string, number>();

  for (const t of transactions) {
    if (t.type !== 'expense') continue;
    if (!t.date.startsWith(targetMonth)) continue;
    const prev = spentByCategory.get(t.category) ?? 0;
    spentByCategory.set(t.category, prev + Math.round(t.amount));
  }

  return budgets
    .filter((b) => b.month === targetMonth)
    .map((budget) => {
      const spent = spentByCategory.get(budget.category) ?? 0;
      const limit = Math.round(budget.limit);
      const remaining = limit - spent;
      const utilization = limit > 0 ? Math.round((spent / limit) * 100) : 0;

      let state: BudgetStatus['state'] = 'on_track';
      if (spent > limit) {
        state = 'exceeded';
      } else if (utilization >= 80) {
        state = 'warning';
      }

      return {
        budget,
        spent,
        remaining,
        utilization,
        state,
      };
    })
    .sort((a, b) => b.utilization - a.utilization);
}

export function calculateGoalStatus(goal: SavingsGoal): GoalStatus {
  const target = Math.round(goal.targetAmount);
  const current = Math.round(goal.currentAmount);
  const percentage =
    target > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;
  const remaining = Math.max(0, target - current);
  return {
    goal,
    percentage,
    remaining,
    isCompleted: target > 0 && current >= target,
  };
}

export function generateFinancialInsights(
  summary: SummaryMetrics,
  categories: CategoryBreakdownItem[],
  budgetStatuses: BudgetStatus[],
  goals: SavingsGoal[],
  lang: AppLanguage = 'en'
): FinancialInsight[] {
  const insights: FinancialInsight[] = [];

  if (summary.periodIncome > 0) {
    const savedFmt = formatDZD(summary.periodSavings, { lang });
    const deficitFmt = formatDZD(Math.abs(summary.periodSavings), { lang });
    if (summary.savingsRate >= 25) {
      insights.push({
        id: 'savings-strong',
        tone: 'positive',
        title:
          lang === 'fr'
            ? `Bon taux d'épargne à ${summary.savingsRate}%`
            : lang === 'ar'
              ? `نسبة ادخار قوية بلغت \u2066${summary.savingsRate}%\u2069`
              : `Strong savings rate at ${summary.savingsRate}%`,
        detail:
          lang === 'fr'
            ? `Vous avez conservé ${savedFmt} de vos revenus sur cette période.`
            : lang === 'ar'
              ? `احتفظت بـ ${savedFmt} من دخلك خلال هذه الفترة.`
              : `You retained ${savedFmt} of your income in this period.`,
      });
    } else if (summary.savingsRate >= 0) {
      insights.push({
        id: 'savings-moderate',
        tone: 'neutral',
        title:
          lang === 'fr'
            ? `Taux d'épargne à ${summary.savingsRate}%`
            : lang === 'ar'
              ? `نسبة الادخار عند \u2066${summary.savingsRate}%\u2069`
              : `Savings rate at ${summary.savingsRate}%`,
        detail:
          lang === 'fr'
            ? `Viser 20%+ d'épargne mensuelle renforce votre réserve en DZD.`
            : lang === 'ar'
              ? `الادخار بنسبة \u206620%+\u2069 شهرياً يقوي احتياطيك بالدينار.`
              : `Aiming for 20%+ monthly retention strengthens your DZD reserve.`,
      });
    } else {
      insights.push({
        id: 'savings-negative',
        tone: 'critical',
        title:
          lang === 'fr'
            ? 'Les dépenses dépassent les revenus'
            : lang === 'ar'
              ? 'المصاريف تتجاوز الدخل في هذه الفترة'
              : 'Expenses exceed income in this period',
        detail:
          lang === 'fr'
            ? `Les sorties dépassent les entrées de ${deficitFmt}.`
            : lang === 'ar'
              ? `المصاريف أعلى من المداخيل بـ ${deficitFmt}.`
              : `Outflows are ${deficitFmt} higher than inflows.`,
      });
    }
  }

  const exceededBudgets = budgetStatuses.filter((b) => b.state === 'exceeded');
  const warningBudgets = budgetStatuses.filter((b) => b.state === 'warning');

  if (exceededBudgets.length > 0) {
    const top = exceededBudgets[0];
    const catName = translateCategory(top.budget.category, lang);
    const spentFmt = formatDZD(top.spent, { lang });
    const limitFmt = formatDZD(top.budget.limit, { lang });
    insights.push({
      id: 'budget-exceeded',
      tone: 'critical',
      title:
        lang === 'fr'
          ? `Budget ${catName} dépassé`
          : lang === 'ar'
            ? `تم تجاوز ميزانية ${catName}`
            : `${catName} budget exceeded`,
      detail:
        lang === 'fr'
          ? `${spentFmt} dépensés sur un plafond de ${limitFmt}.`
          : lang === 'ar'
            ? `تم صرف ${spentFmt} من سقف ${limitFmt}.`
            : `Spent ${spentFmt} against a ${limitFmt} limit.`,
    });
  } else if (warningBudgets.length > 0) {
    const top = warningBudgets[0];
    const catName = translateCategory(top.budget.category, lang);
    const remainingFmt = formatDZD(top.remaining, { lang });
    insights.push({
      id: 'budget-warning',
      tone: 'warning',
      title:
        lang === 'fr'
          ? `${catName} proche du plafond mensuel`
          : lang === 'ar'
            ? `${catName} قريب من السقف الشهري`
            : `${catName} nearing monthly limit`,
      detail:
        lang === 'fr'
          ? `${top.utilization}% utilisés, ${remainingFmt} restants.`
          : lang === 'ar'
            ? `تم استخدام \u2066${top.utilization}%\u2069 والمتبقي ${remainingFmt}.`
            : `${top.utilization}% utilized with ${remainingFmt} remaining.`,
    });
  }

  if (categories.length > 0) {
    const topCat = categories[0];
    const catName = translateCategory(topCat.category, lang);
    const topAmountFmt = formatDZD(topCat.amount, { lang });
    insights.push({
      id: 'top-category',
      tone: 'neutral',
      title:
        lang === 'fr'
          ? `Plus grosse dépense : ${catName}`
          : lang === 'ar'
            ? `أكبر مصروف: ${catName}`
            : `Top spend: ${catName}`,
      detail:
        lang === 'fr'
          ? `Représente ${topCat.percentage}% des dépenses (${topAmountFmt}).`
          : lang === 'ar'
            ? `يمثل \u2066${topCat.percentage}%\u2069 من مصاريف الفترة (${topAmountFmt}).`
            : `Accounts for ${topCat.percentage}% of period expenses (${topAmountFmt}).`,
    });
  }

  if (goals.length > 0) {
    const statuses = goals.map(calculateGoalStatus).sort((a, b) => b.percentage - a.percentage);
    const closest = statuses.find((s) => !s.isCompleted) ?? statuses[0];
    if (closest) {
      const targetFmt = formatDZD(closest.goal.targetAmount, { lang });
      const remainingFmt = formatDZD(closest.remaining, { lang });
      insights.push({
        id: 'goal-progress',
        tone: closest.isCompleted ? 'positive' : 'neutral',
        title: closest.isCompleted
          ? lang === 'fr'
            ? `Objectif atteint : ${closest.goal.name}`
            : lang === 'ar'
              ? `تم تحقيق الهدف: ${closest.goal.name}`
              : `Goal reached: ${closest.goal.name}`
          : lang === 'fr'
            ? `${closest.goal.name} financé à ${closest.percentage}%`
            : lang === 'ar'
              ? `${closest.goal.name} مكتمل بنسبة \u2066${closest.percentage}%\u2069`
              : `${closest.goal.name} is ${closest.percentage}% funded`,
        detail: closest.isCompleted
          ? lang === 'fr'
            ? `Objectif de ${targetFmt} atteint.`
            : lang === 'ar'
              ? `تم بلوغ هدف ${targetFmt}.`
              : `Target of ${targetFmt} achieved.`
          : lang === 'fr'
            ? `${remainingFmt} restants pour atteindre l'objectif.`
            : lang === 'ar'
              ? `متبقي ${remainingFmt} لتحقيق الهدف.`
              : `${remainingFmt} left to reach your target.`,
      });
    }
  }

  return insights.slice(0, 4);
}
