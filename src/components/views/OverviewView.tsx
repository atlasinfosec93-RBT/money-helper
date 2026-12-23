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
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Info,
  Plus,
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
import { ChartTooltip } from '../charts/ChartTooltip';
import { RoundDonutChart, type DonutSlice } from '../charts/RoundDonutChart';
import type { TransactionPreset } from '../modals/TransactionModal';

const DONUT_COLORS_LIGHT = [
  '#0B7A5A',
  '#335C81',
  '#A36507',
  '#52606D',
  '#8C4A5E',
  '#8A94A0',
];

const DONUT_COLORS_DARK = [
  '#2BB888',
  '#6DA1CE',
  '#E0A238',
  '#848E9A',
  '#C47D92',
  '#4F5965',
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
  const accentHex = isDark ? '#2BB888' : '#0B7A5A';
  const expenseBarHex = isDark ? '#3F4854' : '#9AA4B0';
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

  return (
    <div className="space-y-8">
      {/* Editorial Header & Timeframe Controls */}
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h2 className="page-title">{t(lang, 'overviewTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
            {t(lang, 'overviewSubtitlePrefix')}{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {activeRangeLabel}
            </span>
            <span className="mx-1.5" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num whitespace-nowrap">
              {formatEntriesCount(summary.transactionCount, lang)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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

          <button
            type="button"
            onClick={onToggleBalances}
            aria-label={
              settings.showBalances ? t(lang, 'hideBalances') : t(lang, 'showBalances')
            }
            className="sm:hidden btn-secondary py-1.5 px-2.5"
          >
            {settings.showBalances ? (
              <EyeOff className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5" />
            )}
          </button>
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

      {/* Asymmetric Executive KPI Band (Hairline-Divided Single Surface) */}
      <section
        aria-label="Key financial metrics"
        className="surface-panel overflow-hidden stagger-1"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Dominant Balance Anchor */}
          <div className="lg:col-span-5 p-6 sm:p-7 flex flex-col justify-between border-b lg:border-b-0 lg:border-e border-[var(--border)] bg-[var(--surface)]">
            <div className="flex items-center justify-between gap-2">
              <span className="meta-label">{t(lang, 'totalBalance')}</span>
              <span className="text-[11px] font-medium text-[var(--text-muted)]">
                {t(lang, 'available')}
              </span>
            </div>

            <div className="mt-5 sm:mt-7">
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
            </div>
          </div>

          {/* Secondary 2x2 Hairline Ledger Metrics */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 border-[var(--border)]">
            {/* Period Income */}
            <div className="p-5 sm:p-6 flex flex-col justify-between sm:border-b sm:border-e border-[var(--border)]">
              <span className="meta-label">
                {cadenceView === 'weekly'
                  ? t(lang, 'weeklyIncome')
                  : t(lang, 'monthlyIncome')}
              </span>
              <div className="mt-3">
                <p
                  data-testid="metric-period-income"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] rtl:text-start"
                >
                  <AnimatedNumber
                    value={summary.periodIncome}
                    formatter={(v) => fmt(v)}
                  />
                </p>
                <p className="mt-1 text-xs text-[var(--positive)] font-medium">
                  {t(lang, 'inflows')} · {activeRangeLabel}
                </p>
              </div>
            </div>

            {/* Period Expenses */}
            <div className="p-5 sm:p-6 flex flex-col justify-between sm:border-b border-[var(--border)]">
              <span className="meta-label">
                {cadenceView === 'weekly'
                  ? t(lang, 'weeklyExpenses')
                  : t(lang, 'monthlyExpenses')}
              </span>
              <div className="mt-3">
                <p
                  data-testid="metric-period-expenses"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] rtl:text-start"
                >
                  <AnimatedNumber
                    value={summary.periodExpenses}
                    formatter={(v) => fmt(v)}
                  />
                </p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {t(lang, 'outflows')} · {activeRangeLabel}
                </p>
              </div>
            </div>

            {/* Net Savings */}
            <div className="p-5 sm:p-6 flex flex-col justify-between sm:border-e border-[var(--border)]">
              <span className="meta-label">{t(lang, 'netSavings')}</span>
              <div className="mt-3">
                <p
                  data-testid="metric-period-savings"
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className={`text-xl sm:text-2xl font-semibold tracking-tight rtl:text-start ${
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
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {t(lang, 'incomeMinusExpenses')}
                </p>
              </div>
            </div>

            {/* Savings Rate */}
            <div className="p-5 sm:p-6 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2">
                <span className="meta-label">{t(lang, 'savingsRate')}</span>
                <span
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="text-[11px] font-mono-num text-[var(--text-muted)]"
                >
                  {t(lang, 'target20')}
                </span>
              </div>
              <div className="mt-3">
                <p
                  data-testid="metric-savings-rate"
                  className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)] font-mono-num"
                >
                  {settings.showBalances ? `${summary.savingsRate}%` : '••%'}
                </p>
                <div className="mt-2.5 h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      summary.savingsRate >= 20
                        ? 'bg-[var(--positive)]'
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

      {/* Primary Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 stagger-2">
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
                      <stop offset="0%" stopColor={accentHex} stopOpacity={0.22} />
                      <stop offset="100%" stopColor={accentHex} stopOpacity={0} />
                    </linearGradient>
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
                    strokeWidth={2}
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
                  content={
                    <ChartTooltip
                      showBalances={settings.showBalances}
                      currencyStyle={settings.currencyStyle}
                      lang={lang}
                    />
                  }
                />
                <Bar
                  dataKey="income"
                  name={t(lang, 'incomeLabel')}
                  fill={accentHex}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="expenses"
                  name={t(lang, 'expensesLabel')}
                  fill={expenseBarHex}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Ledger & Spending Breakdown */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 stagger-3">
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
                      className="w-full px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 text-start hover:bg-[var(--surface-hover)] transition-colors"
                    >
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
                      <span
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className={`text-[13px] font-mono-num font-semibold whitespace-nowrap shrink-0 ${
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
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-5">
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

                return (
                  <div key={status.budget.id} className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[var(--text-primary)] truncate">
                        {translateCategory(status.budget.category, lang)}
                      </span>
                      <span
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className="font-mono-num text-[var(--text-muted)] shrink-0"
                      >
                        {fmt(status.spent)} / {fmt(status.budget.limit)}
                      </span>
                    </div>
                    <div className="h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                        style={{
                          width: `${Math.min(100, status.utilization)}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span
                        className={
                          status.state === 'exceeded'
                            ? 'text-[var(--danger)] font-medium'
                            : status.state === 'warning'
                              ? 'text-[var(--warning)] font-medium'
                              : ''
                        }
                      >
                        {statusLabel} · {status.utilization}%
                      </span>
                      <span className="font-mono-num inline-flex items-center gap-1">
                        <span dir={lang === 'ar' ? 'rtl' : 'ltr'}>
                          {fmt(
                            status.remaining >= 0
                              ? status.remaining
                              : Math.abs(status.remaining)
                          )}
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
        <section className="surface-panel overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-[var(--border)] flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <CalendarClock className="w-4 h-4 text-[var(--warning)] shrink-0" />
              <div>
                <h3 className="section-title">{t(lang, 'upcomingBillsLabel')}</h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {t(lang, 'billsSub')}
                </p>
              </div>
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
