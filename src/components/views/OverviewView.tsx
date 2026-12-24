import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Plus,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  AppSettings,
  Budget,
  DateRangePreset,
  NavSection,
  RecurringBill,
  SavingsGoal,
  SlefRecord,
  Transaction,
} from '../../types/finance';
import {
  calculateSlefSummary,
  getBillCountdown,
} from '../../utils/billsAndSlef';
import {
  calculateBudgetStatuses,
  calculateCategoryBreakdown,
  calculateDailySeries,
  calculateMonthlySeries,
  calculateSummaryMetrics,
  filterAndSortTransactions,
  filterTransactionsByRange,
  generateFinancialInsights,
} from '../../utils/calculations';
import {
  calculateAlgerianPayAllocation,
  loadAllocatorProfile,
  saveAllocatorProfile,
} from '../../utils/algerianAllocator';
import {
  formatDZD,
  formatShortDate,
  getCurrencyUnit,
  parseDZDInput,
  toYearMonth,
} from '../../utils/formatters';
import { formatDaysCount, formatEntriesCount, t, translateCategory, translateRange } from '../../utils/i18n';
import { AnimatedNumber, EmptyState } from '../ui/Primitives';
import { CategoryIcon } from '../ui/CategoryIcon';
import { ChartTooltip } from '../charts/ChartTooltip';
import { RoundDonutChart, type DonutSlice } from '../charts/RoundDonutChart';
import type { TransactionPreset } from '../modals/TransactionModal';

const DONUT_COLORS_LIGHT = [
  '#066C52',
  '#2B5B84',
  '#A26B18',
  '#52606D',
  '#8C485F',
  '#8A94A0',
];

const DONUT_COLORS_DARK = [
  '#34D399',
  '#7EB0E0',
  '#C9A96E',
  '#8F9BAB',
  '#C9829D',
  '#525C68',
];

interface OverviewViewProps {
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  bills?: RecurringBill[];
  slef?: SlefRecord[];
  settings: AppSettings;
  onToggleBalances: () => void;
  onOpenAddTransaction: (preset?: TransactionPreset) => void;
  onEditTransaction: (tx: Transaction) => void;
  onNavigate: (section: NavSection) => void;
  onMarkBillPaid?: (billId: string) => void;
  onApplyPayPlan?: (
    allocations: { category: string; limit: number }[],
    month: string,
    options?: { recordPayAmount?: number }
  ) => void;
}

const RANGE_PRESETS: DateRangePreset[] = [
  'this_month',
  'last_7_days',
  'last_30_days',
  'last_month',
  'last_90_days',
  'all_time',
];

export function OverviewView({
  transactions,
  budgets,
  goals,
  bills = [],
  slef = [],
  settings,
  onToggleBalances,
  onOpenAddTransaction,
  onEditTransaction,
  onNavigate,
  onMarkBillPaid,
  onApplyPayPlan,
}: OverviewViewProps) {
  const lang = settings.language;
  const isDark = settings.theme === 'dark';
  const accentHex = isDark ? '#34D399' : '#066C52';
  const accentEndHex = isDark ? '#20B896' : '#0A8666';
  const expenseBarHex = isDark ? '#3B4654' : '#9AA5B2';
  const donutPalette = isDark ? DONUT_COLORS_DARK : DONUT_COLORS_LIGHT;

  const [dateRange, setDateRange] = useState<DateRangePreset>('this_month');
  const [cadenceView, setCadenceView] = useState<'monthly' | 'weekly'>(
    settings.defaultOverviewMode
  );
  const [quickPayInput, setQuickPayInput] = useState('0');
  const [quickPayError, setQuickPayError] = useState('');

  const now = useMemo(() => new Date(), []);
  const currentMonthStr = useMemo(() => toYearMonth(now), [now]);

  const effectiveRange: DateRangePreset =
    cadenceView === 'weekly' && dateRange === 'this_month'
      ? 'last_7_days'
      : dateRange;

  const periodTransactions = useMemo(
    () => filterTransactionsByRange(transactions, effectiveRange, now),
    [transactions, effectiveRange, now]
  );

  const summary = useMemo(
    () => calculateSummaryMetrics(transactions, periodTransactions),
    [transactions, periodTransactions]
  );

  const categoryBreakdown = useMemo(
    () => calculateCategoryBreakdown(periodTransactions, 'expense'),
    [periodTransactions]
  );

  const expenseSlices = useMemo<DonutSlice[]>(() => {
    if (categoryBreakdown.length === 0) return [];
    const top = categoryBreakdown.slice(0, 5).map((item, idx) => ({
      name: translateCategory(item.category, lang),
      value: item.amount,
      color: donutPalette[idx % donutPalette.length],
      percentage: item.percentage,
    }));
    if (categoryBreakdown.length > 5) {
      const restAmount = categoryBreakdown
        .slice(5)
        .reduce((sum, item) => sum + item.amount, 0);
      const total = categoryBreakdown.reduce((sum, item) => sum + item.amount, 0);
      top.push({
        name: translateCategory('Other', lang),
        value: restAmount,
        color: donutPalette[5],
        percentage: total > 0 ? Math.round((restAmount / total) * 1000) / 10 : 0,
      });
    }
    return top;
  }, [categoryBreakdown, lang, donutPalette]);

  const budgetStatuses = useMemo(
    () => calculateBudgetStatuses(budgets, transactions, currentMonthStr),
    [budgets, transactions, currentMonthStr]
  );

  const monthlySeries = useMemo(
    () => calculateMonthlySeries(transactions, now, 6, lang),
    [transactions, now, lang]
  );

  const dailySeries = useMemo(
    () =>
      calculateDailySeries(
        transactions,
        now,
        cadenceView === 'weekly' ? 7 : 14,
        lang
      ),
    [transactions, now, cadenceView, lang]
  );

  const recentTransactions = useMemo(
    () =>
      filterAndSortTransactions(transactions, {
        sortBy: 'date',
        sortDir: 'desc',
      }).slice(0, 6),
    [transactions]
  );

  const insights = useMemo(
    () =>
      generateFinancialInsights(
        summary,
        categoryBreakdown,
        budgetStatuses,
        goals,
        lang
      ),
    [summary, categoryBreakdown, budgetStatuses, goals, lang]
  );

  const slefSummary = useMemo(
    () => calculateSlefSummary(slef, summary.totalBalance),
    [slef, summary.totalBalance]
  );

  const upcomingBills = useMemo(
    () =>
      [...bills]
        .filter((b) => b.status === 'active')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
        .slice(0, 4),
    [bills]
  );

  const fmt = (val: number, opts?: { signed?: boolean; compact?: boolean }) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      signed: opts?.signed,
      compact: opts?.compact,
      lang,
    });

  const handleCadenceChange = (mode: 'monthly' | 'weekly') => {
    setCadenceView(mode);
    setDateRange(mode === 'weekly' ? 'last_7_days' : 'this_month');
  };

  const activeRangeLabel = translateRange(effectiveRange, lang);
  const axisColor = isDark ? '#848E9A' : '#606873';
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(17,19,21,0.065)';

  const hour = now.getHours();
  const greeting =
    lang === 'ar'
      ? hour < 12
        ? 'صباح الخير'
        : hour < 18
          ? 'مساء الخير'
          : 'طاب مساؤك'
      : lang === 'fr'
        ? hour < 12
          ? 'Bonjour'
          : hour < 18
            ? 'Bon après-midi'
            : 'Bonsoir'
        : hour < 12
          ? 'Good morning'
          : hour < 18
            ? 'Good afternoon'
            : 'Good evening';

  return (
    <div className="flex flex-col gap-5 lg:gap-8">
      {/* Editorial Header & Timeframe Controls (Compact greeting row on phone, editorial header on laptop) */}
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 md:gap-4 pb-0 md:pb-5 md:border-b md:border-[var(--border)]">
        <div className="lg:hidden">
          <p className="text-[11px] font-medium text-[var(--accent)] tracking-wide rtl:tracking-normal">
            {greeting}
          </p>
        </div>

        <div className="hidden lg:block space-y-1">
          <p className="text-[11px] font-medium text-[var(--accent)] tracking-wide rtl:tracking-normal">
            {greeting}
          </p>
          <h2 className="page-title">{t(lang, 'overviewTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed">
            <span>{t(lang, 'overviewSubtitlePrefix')} </span>
            <span className="font-medium text-[var(--text-primary)] whitespace-nowrap">
              {activeRangeLabel}
            </span>
            <span className="mx-2 opacity-60" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num whitespace-nowrap">
              {formatEntriesCount(summary.transactionCount, lang)}
            </span>
          </p>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2.5">
          <div
            className="segmented-track"
            role="group"
            aria-label="Overview timeframe mode"
          >
            <button
              type="button"
              onClick={() => handleCadenceChange('monthly')}
              className={`segmented-btn ${
                cadenceView === 'monthly' ? 'segmented-btn-active' : ''
              }`}
            >
              {t(lang, 'monthly')}
            </button>
            <button
              type="button"
              onClick={() => handleCadenceChange('weekly')}
              className={`segmented-btn ${
                cadenceView === 'weekly' ? 'segmented-btn-active' : ''
              }`}
            >
              {t(lang, 'weekly')}
            </button>
          </div>

          <label className="sr-only" htmlFor="overview-range-select">
            {t(lang, 'filterDateRange')}
          </label>
          <select
            id="overview-range-select"
            value={effectiveRange}
            onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
            className="input-field w-auto py-1.5 ps-3 text-xs font-medium"
          >
            {RANGE_PRESETS.map((preset) => (
              <option key={preset} value={preset}>
                {translateRange(preset, lang)}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* First-Run Actual Pay Prompt */}
      {transactions.length === 0 && budgets.length === 0 && onApplyPayPlan && (
        <section
          aria-label={t(lang, 'startPayTitle')}
          className="surface-panel p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5 stagger-1"
        >
          <div className="max-w-xl space-y-1.5">
            <h3 className="text-[15px] sm:text-base font-semibold tracking-tight text-[var(--text-primary)]">
              {t(lang, 'startPayTitle')}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              {t(lang, 'startPayDesc')}
            </p>
            {quickPayError && (
              <p className="text-xs text-[var(--danger)] pt-1">{quickPayError}</p>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = parseDZDInput(quickPayInput);
              if (parsed === null || parsed < 5000) {
                setQuickPayError(t(lang, 'enterPayFirstErr'));
                return;
              }
              setQuickPayError('');
              const savedProfile = loadAllocatorProfile();
              const nextProfile = { ...savedProfile, monthlyPay: parsed };
              saveAllocatorProfile(nextProfile);
              const plan = calculateAlgerianPayAllocation(nextProfile, lang);
              onApplyPayPlan(
                plan.allocations.map((a) => ({
                  category: a.category,
                  limit: a.amount,
                })),
                currentMonthStr,
                { recordPayAmount: parsed }
              );
            }}
            className="flex flex-col sm:flex-row sm:items-center gap-2.5 shrink-0"
            noValidate
          >
            <div dir="ltr" className="relative">
              <label htmlFor="overview-start-pay" className="sr-only">
                {t(lang, 'monthlyPayDzd')}
              </label>
              <input
                id="overview-start-pay"
                type="text"
                inputMode="numeric"
                value={quickPayInput}
                onChange={(e) => {
                  const cleaned = e.target.value.replace(/^0+(?=\d)/, '');
                  setQuickPayInput(cleaned);
                  setQuickPayError('');
                }}
                placeholder="0"
                className="input-field w-full sm:w-44 pe-12 ps-3.5 py-2 font-mono-num font-semibold"
              />
              <span className="absolute end-3 top-1/2 -translate-y-1/2 text-[11px] font-mono-num text-[var(--text-muted)] pointer-events-none">
                {getCurrencyUnit(lang)}
              </span>
            </div>
            <button type="submit" className="btn-primary py-2">
              {t(lang, 'startPaySaveBtn')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="btn-secondary py-2 text-xs"
            >
              {t(lang, 'startPayCustomizeBtn')}
            </button>
          </form>
        </section>
      )}

      {/* MOBILE-ONLY: Native Private-Bank Card & Quick Actions */}
      <section aria-label="Mobile wallet overview" className="lg:hidden space-y-4 stagger-1">
        <div className="mobile-wallet-card p-5">
          <div className="relative z-10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-white/65 rtl:normal-case rtl:tracking-normal rtl:text-xs">
              {t(lang, 'totalBalance')}
            </span>
            <span className="text-[11px] font-medium text-[#DFC48F] font-mono-num">
              {getCurrencyUnit(lang)} · {t(lang, 'available')}
            </span>
          </div>

          <div className="relative z-10 mt-4">
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="text-[32px] font-semibold tracking-tight leading-none text-white font-mono-num rtl:text-start"
            >
              <AnimatedNumber
                value={summary.totalBalance}
                formatter={(v) => fmt(v)}
              />
            </p>
            <p className="mt-2 text-xs text-white/65">
              {slefSummary.totalBorrowedOpen > 0
                ? `${t(lang, 'realAvailableBalance')}: ${fmt(slefSummary.realAvailableBalance)}`
                : `${activeRangeLabel} · ${formatEntriesCount(summary.transactionCount, lang)}`}
            </p>
          </div>

          {summary.periodIncome + summary.periodExpenses > 0 && (() => {
            const flowTotal = summary.periodIncome + summary.periodExpenses;
            const inflowPct = Math.round((summary.periodIncome / flowTotal) * 100);
            const outflowPct = 100 - inflowPct;
            return (
              <div className="relative z-10 mt-4 h-[3px] w-full rounded-full bg-white/12 overflow-hidden flex gap-[2px]">
                {inflowPct > 0 && (
                  <div
                    className="h-full rounded-full bg-[#34D399] animate-progress-fill"
                    style={{ width: `${inflowPct}%` }}
                  />
                )}
                {outflowPct > 0 && (
                  <div
                    className="h-full rounded-full bg-white/40 animate-progress-fill"
                    style={{ width: `${outflowPct}%` }}
                  />
                )}
              </div>
            );
          })()}

          <div className="relative z-10 mt-4 pt-3.5 border-t border-white/12 grid grid-cols-3 gap-2">
            <div className="min-w-0">
              <span className="block text-[10px] uppercase tracking-[0.06em] text-white/55 rtl:normal-case rtl:tracking-normal">
                {t(lang, 'incomeLabel')}
              </span>
              <span
                dir="ltr"
                className="mt-0.5 block text-[13px] font-semibold font-mono-num text-[#6EE7B7] rtl:text-end truncate"
              >
                {settings.showBalances
                  ? `+${Math.round(summary.periodIncome).toLocaleString('en-US')}`
                  : '••••'}
              </span>
            </div>
            <div className="min-w-0 border-s border-white/12 ps-2.5">
              <span className="block text-[10px] uppercase tracking-[0.06em] text-white/55 rtl:normal-case rtl:tracking-normal">
                {t(lang, 'expensesLabel')}
              </span>
              <span
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="mt-0.5 block text-[13px] font-semibold font-mono-num text-white/95 truncate"
              >
                {settings.showBalances
                  ? Math.round(summary.periodExpenses).toLocaleString('en-US')
                  : '••••'}
              </span>
            </div>
            <div className="min-w-0 border-s border-white/12 ps-2.5">
              <span className="block text-[10px] uppercase tracking-[0.06em] text-white/55 rtl:normal-case rtl:tracking-normal">
                {t(lang, 'savingsRate')}
              </span>
              <span
                dir="ltr"
                className="mt-0.5 block text-[13px] font-semibold font-mono-num text-[#DFC48F] rtl:text-end truncate"
              >
                {settings.showBalances ? `${summary.savingsRate}%` : '••%'}
              </span>
            </div>
          </div>
        </div>

        {/* Native 4-Up Quick Actions */}
        <div className="grid grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => onOpenAddTransaction({ type: 'income' })}
            className="flex flex-col items-center gap-1.5 py-3 px-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
              <ArrowDownLeft className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[11px] font-medium text-[var(--text-primary)] truncate max-w-full">
              {t(lang, 'incomeLabel')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAddTransaction({ type: 'expense' })}
            className="flex flex-col items-center gap-1.5 py-3 px-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-[var(--surface-elevated)] text-[var(--text-primary)] flex items-center justify-center">
              <ArrowUpRight className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[11px] font-medium text-[var(--text-primary)] truncate max-w-full">
              {lang === 'ar' ? 'مصروف' : lang === 'fr' ? 'Dépense' : 'Expense'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('obligations')}
            className="flex flex-col items-center gap-1.5 py-3 px-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-[var(--surface-elevated)] text-[var(--text-primary)] flex items-center justify-center">
              <CalendarClock className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[11px] font-medium text-[var(--text-primary)] truncate max-w-full">
              {t(lang, 'navObligationsShort')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('budgets')}
            className="flex flex-col items-center gap-1.5 py-3 px-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-sm)] active:scale-95 transition-transform"
          >
            <span className="w-9 h-9 rounded-xl bg-[var(--surface-elevated)] text-[var(--text-primary)] flex items-center justify-center">
              <Target className="w-[18px] h-[18px]" />
            </span>
            <span className="text-[11px] font-medium text-[var(--text-primary)] truncate max-w-full">
              {t(lang, 'navBudgets')}
            </span>
          </button>
        </div>
      </section>

      {/* LAPTOP-ONLY: Asymmetric Executive KPI Band (Hairline-Divided Single Surface) */}
      <section
        aria-label="Key financial metrics"
        className="hidden lg:block surface-panel overflow-hidden stagger-1"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Dominant Balance Anchor */}
          <div
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
              e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
            }}
            className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between border-b lg:border-b-0 lg:border-e border-[var(--border)] hero-anchor-surface"
          >
            <div className="relative z-10 flex items-center justify-between gap-2">
              <span className="meta-label">{t(lang, 'totalBalance')}</span>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                {t(lang, 'available')}
              </span>
            </div>

            <div className="relative z-10 mt-5 sm:mt-7">
              <p
                data-testid="metric-total-balance"
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="display-hero rtl:text-start"
              >
                <AnimatedNumber
                  value={summary.totalBalance}
                  formatter={(v) => fmt(v)}
                />
              </p>

              {slefSummary.totalBorrowedOpen > 0 ? (
                <p className="mt-2.5 text-xs text-[var(--warning)] flex items-center gap-1.5 flex-wrap">
                  <span>{t(lang, 'realAvailableBalance')}:</span>
                  <span
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className="font-mono-num font-semibold"
                  >
                    {fmt(slefSummary.realAvailableBalance)}
                  </span>
                </p>
              ) : (
                <p className="mt-2 text-xs text-[var(--text-muted)]">
                  {t(lang, 'yourTotalMoney')}
                </p>
              )}

              {summary.periodIncome + summary.periodExpenses > 0 && (() => {
                const flowTotal = summary.periodIncome + summary.periodExpenses;
                const inflowPct = Math.round((summary.periodIncome / flowTotal) * 100);
                const outflowPct = 100 - inflowPct;
                return (
                  <div className="mt-6 pt-4 border-t border-[var(--border)] space-y-2">
                    <div className="h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden flex gap-[2px]">
                      {inflowPct > 0 && (
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-end)] animate-progress-fill"
                          style={{ width: `${inflowPct}%` }}
                        />
                      )}
                      {outflowPct > 0 && (
                        <div
                          className="h-full rounded-full bg-[var(--text-muted)]/45 animate-progress-fill"
                          style={{ width: `${outflowPct}%` }}
                        />
                      )}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)] font-mono-num">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                        <span>{t(lang, 'incomeLabel')}</span>
                        <bdi dir="ltr" className="text-[var(--text-primary)] font-medium">
                          {inflowPct}%
                        </bdi>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--text-muted)]/60" />
                        <span>{t(lang, 'expensesLabel')}</span>
                        <bdi dir="ltr" className="text-[var(--text-secondary)] font-medium">
                          {outflowPct}%
                        </bdi>
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Secondary 2x2 Hairline Ledger Metrics */}
          <div className="lg:col-span-7 grid grid-cols-2 border-[var(--border)]">
            {/* Period Income */}
            <div className="p-4 sm:p-6 flex flex-col justify-between border-b border-e border-[var(--border)]">
              <span className="meta-label text-[10px] sm:text-[11px]">
                {cadenceView === 'weekly'
                  ? t(lang, 'weeklyIncome')
                  : t(lang, 'monthlyIncome')}
              </span>
              <div className="mt-2.5 sm:mt-3">
                <p
                  data-testid="metric-period-income"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="text-base sm:text-xl xl:text-2xl font-semibold tracking-tight text-[var(--text-primary)] rtl:text-start whitespace-nowrap"
                >
                  <AnimatedNumber
                    value={summary.periodIncome}
                    formatter={(v) => fmt(v)}
                  />
                </p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--positive)] font-medium truncate">
                  {t(lang, 'inflows')} · {activeRangeLabel}
                </p>
              </div>
            </div>

            {/* Period Expenses */}
            <div className="p-4 sm:p-6 flex flex-col justify-between border-b border-[var(--border)]">
              <span className="meta-label text-[10px] sm:text-[11px]">
                {cadenceView === 'weekly'
                  ? t(lang, 'weeklyExpenses')
                  : t(lang, 'monthlyExpenses')}
              </span>
              <div className="mt-2.5 sm:mt-3">
                <p
                  data-testid="metric-period-expenses"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="text-base sm:text-xl xl:text-2xl font-semibold tracking-tight text-[var(--text-primary)] rtl:text-start whitespace-nowrap"
                >
                  <AnimatedNumber
                    value={summary.periodExpenses}
                    formatter={(v) => fmt(v)}
                  />
                </p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
                  {t(lang, 'outflows')} · {activeRangeLabel}
                </p>
              </div>
            </div>

            {/* Net Savings */}
            <div className="p-4 sm:p-6 flex flex-col justify-between border-e border-[var(--border)]">
              <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'netSavings')}</span>
              <div className="mt-2.5 sm:mt-3">
                <p
                  data-testid="metric-period-savings"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className={`text-base sm:text-xl xl:text-2xl font-semibold tracking-tight rtl:text-start whitespace-nowrap ${
                    summary.periodSavings >= 0
                      ? 'text-[var(--positive)]'
                      : 'text-[var(--danger)]'
                  }`}
                >
                  <AnimatedNumber
                    value={summary.periodSavings}
                    formatter={(v) => fmt(v, { signed: true })}
                  />
                </p>
                <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
                  {t(lang, 'incomeMinusExpenses')}
                </p>
              </div>
            </div>

            {/* Savings Rate */}
            <div className="p-4 sm:p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="meta-label text-[10px] sm:text-[11px] whitespace-nowrap">
                  {t(lang, 'savingsRate')}
                </span>
                <span
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="hidden sm:inline text-[11px] font-mono-num text-[var(--text-muted)] whitespace-nowrap"
                >
                  {t(lang, 'target20')}
                </span>
              </div>
              <div className="mt-2.5 sm:mt-3">
                <p
                  data-testid="metric-savings-rate"
                  dir="ltr"
                  className="text-base sm:text-xl xl:text-2xl font-semibold tracking-tight text-[var(--text-primary)] font-mono-num rtl:text-end whitespace-nowrap"
                >
                  {settings.showBalances ? `${summary.savingsRate}%` : '••%'}
                </p>
                <div className="mt-2.5 h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                  <div
                    className={`h-full rounded-full animate-progress-fill transition-transform duration-500 ${
                      summary.savingsRate >= 20
                        ? 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-end)]'
                        : summary.savingsRate >= 0
                          ? 'bg-[var(--warning)]'
                          : 'bg-[var(--danger)]'
                    }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, summary.savingsRate))}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Charts Grid (Second on laptop, below Recent Activity on phone) */}
      <section className="order-3 lg:order-2 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 stagger-2">
        {/* Spending Overview Area Chart */}
        <div className="lg:col-span-7 surface-panel p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h3 className="section-title">{t(lang, 'spendingOverview')}</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {cadenceView === 'weekly'
                  ? t(lang, 'dailyOutflows7')
                  : t(lang, 'dailyOutflows14')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="group inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'deepAnalytics')}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </button>
          </div>

          <div dir="ltr" className="h-64 w-full">
            {dailySeries.some((d) => d.expenses > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={dailySeries}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient
                      id="overviewSpendGrad"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor={accentHex} stopOpacity={isDark ? 0.32 : 0.24} />
                      <stop offset="52%" stopColor={accentEndHex} stopOpacity={isDark ? 0.08 : 0.06} />
                      <stop offset="100%" stopColor={accentHex} stopOpacity={0} />
                    </linearGradient>
                    {isDark && (
                      <filter id="overviewLineGlow" x="-10%" y="-20%" width="120%" height="150%">
                        <feGaussianBlur stdDeviation="3" result="blur" />
                        <feMerge>
                          <feMergeNode in="blur" />
                          <feMergeNode in="SourceGraphic" />
                        </feMerge>
                      </filter>
                    )}
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={gridColor}
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    minTickGap={22}
                    padding={{ left: 6, right: 10 }}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    domain={[0, (dataMax: number) => (dataMax > 0 ? dataMax : 10000)]}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    width={54}
                    tickFormatter={(v) =>
                      settings.showBalances
                        ? v >= 1000
                          ? `${Math.round(v / 1000)}K`
                          : String(v)
                        : '••'
                    }
                  />
                  <Tooltip
                    content={
                      <ChartTooltip
                        showBalances={settings.showBalances}
                        currencyStyle={settings.currencyStyle}
                        lang={lang}
                      />
                    }
                  />
                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name={t(lang, 'expensesLabel')}
                    stroke={accentHex}
                    strokeWidth={2.25}
                    filter={isDark ? 'url(#overviewLineGlow)' : undefined}
                    activeDot={{
                      r: 5,
                      fill: accentHex,
                      stroke: isDark ? '#0E1116' : '#FFFFFF',
                      strokeWidth: 2,
                    }}
                    fillOpacity={1}
                    fill="url(#overviewSpendGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <EmptyState
                icon={<TrendingUp className="w-4 h-4" />}
                title={t(lang, 'noRecentDaily')}
                description={t(lang, 'noRecentDailyDesc')}
                actionLabel={t(lang, 'addTransaction')}
                onAction={() => onOpenAddTransaction()}
              />
            )}
          </div>
        </div>

        {/* Income vs Expenses Bar Chart */}
        <div className="lg:col-span-5 surface-panel p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4 mb-6">
            <div>
              <h3 className="section-title">{t(lang, 'incomeVsExpenses')}</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {cadenceView === 'weekly'
                  ? t(lang, 'comp7Days')
                  : t(lang, 'comp6Months')}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)] shrink-0">
              <span className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: accentHex }}
                />
                {t(lang, 'incomeLabel')}
              </span>
              <span className="flex items-center gap-1.5">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: expenseBarHex }}
                />
                {t(lang, 'expensesLabel')}
              </span>
            </div>
          </div>

          <div dir="ltr" className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={(cadenceView === 'weekly' ? dailySeries : monthlySeries).map(
                  (pt) => ({
                    label: pt.label,
                    income: pt.income,
                    expenses: pt.expenses,
                  })
                )}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke={gridColor}
                />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, (dataMax: number) => (dataMax > 0 ? dataMax : 10000)]}
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  width={52}
                  tickFormatter={(v) =>
                    settings.showBalances
                      ? v >= 1000
                        ? `${Math.round(v / 1000)}K`
                        : String(v)
                      : '••'
                  }
                />
                <Tooltip
                  cursor={{
                    fill: isDark ? 'rgba(255,255,255,0.035)' : 'rgba(12,17,22,0.035)',
                    radius: 6,
                  }}
                  content={
                    <ChartTooltip
                      showBalances={settings.showBalances}
                      currencyStyle={settings.currencyStyle}
                      lang={lang}
                    />
                  }
                />
                <defs>
                  <linearGradient id="overviewIncomeBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accentHex} stopOpacity={1} />
                    <stop offset="100%" stopColor={accentEndHex} stopOpacity={0.72} />
                  </linearGradient>
                  <linearGradient id="overviewExpenseBar" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={expenseBarHex} stopOpacity={0.95} />
                    <stop offset="100%" stopColor={expenseBarHex} stopOpacity={0.48} />
                  </linearGradient>
                </defs>
                <Bar
                  dataKey="income"
                  name={t(lang, 'incomeLabel')}
                  fill="url(#overviewIncomeBar)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="expenses"
                  name={t(lang, 'expensesLabel')}
                  fill="url(#overviewExpenseBar)"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={24}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Ledger & Spending Breakdown (First below hero on phone, below charts on laptop) */}
      <section className="order-2 lg:order-3 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 stagger-3">
        {/* Recent Transactions */}
        <div className="lg:col-span-7 surface-panel overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4">
            <div>
              <h3 className="section-title">{t(lang, 'recentTransactions')}</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t(lang, 'latestFlows')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="group inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'viewAll')}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <EmptyState
              icon={<Plus className="w-4 h-4" />}
              title={t(lang, 'noTxYet')}
              description={t(lang, 'noTxYetDesc')}
              actionLabel={t(lang, 'addTransaction')}
              onAction={() => onOpenAddTransaction()}
            />
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {recentTransactions.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <li key={tx.id}>
                    <button
                      type="button"
                      onClick={() => onEditTransaction(tx)}
                      className="w-full px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3.5 text-start hover:bg-[var(--surface-hover)] active:bg-[var(--surface-hover)] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon
                          category={tx.category}
                          type={tx.type}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                              {tx.title}
                            </span>
                            {tx.isDemo && settings.showDemoBadge && (
                              <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                                {t(lang, 'sample')}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                            <span>{translateCategory(tx.category, lang)}</span>
                            <span className="mx-1.5" aria-hidden="true">
                              ·
                            </span>
                            <span className="font-mono-num">
                              {formatShortDate(tx.date, lang)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <span
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className={`text-[13px] font-mono-num font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                          isIncome
                            ? 'text-[var(--positive)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {fmt(isIncome ? tx.amount : -tx.amount, {
                          signed: true,
                        })}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Spending Breakdown */}
        <div className="lg:col-span-5 surface-panel p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h3 className="section-title">{t(lang, 'spendingBreakdown')}</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t(lang, 'expenseShareByCat')} · {activeRangeLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="group inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'breakdown')}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </button>
          </div>

          {expenseSlices.length === 0 ? (
            <EmptyState
              icon={<TrendingUp className="w-4 h-4" />}
              title={t(lang, 'noExpensesInPeriod')}
              description={t(lang, 'noExpensesInPeriodDesc')}
              actionLabel={t(lang, 'addTransaction')}
              onAction={() => onOpenAddTransaction()}
            />
          ) : (
            <div className="my-auto">
              <RoundDonutChart
                slices={expenseSlices}
                centerLabel={t(lang, 'periodSpend')}
                centerValue={fmt(summary.periodExpenses, { compact: true })}
                showBalances={settings.showBalances}
                currencyStyle={settings.currencyStyle}
                lang={lang}
                heightClass="h-44"
                innerRadius={46}
                outerRadius={64}
              />
            </div>
          )}
        </div>
      </section>

      {/* Budget Progress & Insights */}
      <section className="order-4 grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 stagger-4">
        <div className="lg:col-span-7 surface-panel p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div>
              <h3 className="section-title">{t(lang, 'monthlyBudgetProgress')}</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t(lang, 'activeCapsFor')} {currentMonthStr}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('budgets')}
              className="group inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'allocatePay')}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </button>
          </div>

          {budgetStatuses.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-4">
              {t(lang, 'noBudgetsSetShort')}
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 xl:gap-x-8 gap-y-5">
              {budgetStatuses.slice(0, 4).map((status) => {
                const barColor =
                  status.state === 'exceeded'
                    ? 'bg-[var(--danger)]'
                    : status.state === 'warning'
                      ? 'bg-[var(--warning)]'
                      : 'bg-[var(--accent)]';
                const statusLabel =
                  status.state === 'exceeded'
                    ? t(lang, 'exceeded')
                    : status.state === 'warning'
                      ? t(lang, 'nearLimit')
                      : t(lang, 'onTrack');

                const spentPlain = settings.showBalances
                  ? Math.round(status.spent).toLocaleString('en-US')
                  : '••••••';
                const limitPlain = settings.showBalances
                  ? Math.round(status.budget.limit).toLocaleString('en-US')
                  : '••••••';
                const unit = getCurrencyUnit(lang);

                return (
                  <div key={status.budget.id} className="space-y-2 min-w-0">
                    <div className="flex items-baseline justify-between gap-2 min-w-0">
                      <span
                        className="text-[13px] font-medium text-[var(--text-primary)] truncate"
                        title={translateCategory(status.budget.category, lang)}
                      >
                        {translateCategory(status.budget.category, lang)}
                      </span>
                      <span
                        className={`text-[11px] font-mono-num shrink-0 whitespace-nowrap inline-flex items-center gap-1 ${
                          status.state === 'exceeded'
                            ? 'text-[var(--danger)] font-medium'
                            : status.state === 'warning'
                              ? 'text-[var(--warning)] font-medium'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        <span>{statusLabel}</span>
                        <span aria-hidden="true" className="opacity-60">·</span>
                        <bdi dir="ltr" className="font-semibold">
                          {status.utilization}%
                        </bdi>
                      </span>
                    </div>
                    <div className="h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                      <div
                        className={`h-full rounded-full animate-progress-fill transition-transform duration-500 ${barColor}`}
                        style={{
                          width: `${Math.min(100, status.utilization)}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-baseline justify-between gap-x-2 gap-y-0.5 flex-wrap text-[11px] text-[var(--text-muted)] font-mono-num">
                      <span
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className="whitespace-nowrap inline-flex items-baseline gap-1"
                      >
                        <bdi dir="ltr">
                          {spentPlain} / {limitPlain}
                        </bdi>
                        <span className="hidden 2xl:inline">{unit}</span>
                      </span>
                      <span className="whitespace-nowrap inline-flex items-baseline gap-1">
                        <span dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                          {fmt(Math.abs(status.remaining))}
                        </span>
                        <span>
                          {status.remaining >= 0
                            ? t(lang, 'leftWord')
                            : t(lang, 'overWord')}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 surface-panel p-5 sm:p-6">
          <div className="mb-4">
            <h3 className="section-title">{t(lang, 'financialInsights')}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'calculatedFromLedger')}
            </p>
          </div>

          {insights.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">
              {t(lang, 'addInsightsHint')}
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {insights.map((insight) => {
                const Icon =
                  insight.tone === 'positive'
                    ? CheckCircle2
                    : insight.tone === 'warning' || insight.tone === 'critical'
                      ? AlertTriangle
                      : Info;
                const iconColor =
                  insight.tone === 'positive'
                    ? 'text-[var(--positive)]'
                    : insight.tone === 'warning'
                      ? 'text-[var(--warning)]'
                      : insight.tone === 'critical'
                        ? 'text-[var(--danger)]'
                        : 'text-[var(--text-muted)]';

                return (
                  <li
                    key={insight.id}
                    className="py-3 first:pt-0 last:pb-0 flex items-start gap-3"
                  >
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {insight.title}
                      </p>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                        {insight.detail}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Upcoming Bills & Installments (Hairline Rows) */}
      {upcomingBills.length > 0 && (
        <section className="order-5 surface-panel overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4">
            <div>
              <h3 className="section-title">{t(lang, 'upcomingBillsLabel')}</h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">
                {t(lang, 'billsSub')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('obligations')}
              className="group inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline whitespace-nowrap shrink-0"
            >
              <span>{t(lang, 'viewAll')}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" />
            </button>
          </div>

          <ul className="divide-y divide-[var(--border)]">
            {upcomingBills.map((bill) => {
              const info = getBillCountdown(bill, now);
              const badgeColor =
                info.urgency === 'overdue'
                  ? 'text-[var(--danger)] font-medium'
                  : info.urgency === 'due_soon'
                    ? 'text-[var(--warning)] font-medium'
                    : 'text-[var(--text-muted)]';

              const dueText =
                info.daysDelta < 0
                  ? `${t(lang, 'overdueByDays')} ${formatDaysCount(Math.abs(info.daysDelta), lang)}`
                  : info.daysDelta === 0
                    ? t(lang, 'dueToday')
                    : `${t(lang, 'dueInDays')} ${formatDaysCount(info.daysDelta, lang)}`;

              return (
                <li
                  key={bill.id}
                  className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-hover)] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                      {bill.name}
                    </p>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span className={badgeColor}>{dueText}</span>
                      {bill.totalInstallments > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-mono-num">
                            {bill.remainingInstallments}/{bill.totalInstallments}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <span
                      dir={lang === 'ar' ? 'rtl' : 'ltr'}
                      className="text-[13px] font-mono-num font-semibold text-[var(--text-primary)]"
                    >
                      {fmt(bill.amount)}
                    </span>
                    {onMarkBillPaid && (
                      <button
                        type="button"
                        onClick={() => onMarkBillPaid(bill.id)}
                        className="btn-secondary py-1.5 px-2.5 text-xs hover:border-[var(--accent)] hover:text-[var(--accent)]"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{t(lang, 'markAsPaid')}</span>
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
