import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import type {
  AppSettings,
  DateRangePreset,
  Transaction,
} from '../../types/finance';
import {
  calculateAverageDailySpending,
  calculateCategoryBreakdown,
  calculateDailySeries,
  calculateMonthlySeries,
  calculateSummaryMetrics,
  filterTransactionsByRange,
} from '../../utils/calculations';
import { formatDZD } from '../../utils/formatters';
import { t, translateCategory, translateRange } from '../../utils/i18n';
import { ChartTooltip } from '../charts/ChartTooltip';
import { RoundDonutChart, type DonutSlice } from '../charts/RoundDonutChart';
import { EmptyState } from '../ui/Primitives';

interface AnalyticsViewProps {
  transactions: Transaction[];
  settings: AppSettings;
  onOpenAddTransaction: () => void;
}

const ANALYTICS_RANGES: { value: DateRangePreset; days: number }[] = [
  { value: 'this_month', days: 30 },
  { value: 'last_30_days', days: 30 },
  { value: 'last_90_days', days: 90 },
  { value: 'all_time', days: 180 },
];

const CATEGORY_COLORS_LIGHT = [
  '#066C52',
  '#2B5B84',
  '#A26B18',
  '#52606D',
  '#8C485F',
  '#267879',
  '#8A94A0',
];

const CATEGORY_COLORS_DARK = [
  '#34D399',
  '#7EB0E0',
  '#C9A96E',
  '#8F9BAB',
  '#C9829D',
  '#5CC4BE',
  '#525C68',
];

export function AnalyticsView({
  transactions,
  settings,
  onOpenAddTransaction,
}: AnalyticsViewProps) {
  const lang = settings.language;
  const isDark = settings.theme === 'dark';
  const accentHex = isDark ? '#34D399' : '#066C52';
  const dangerHex = isDark ? '#E87070' : '#B23438';
  const infoHex = isDark ? '#7EB0E0' : '#2B5B84';
  const slateHex = isDark ? '#525C68' : '#8A94A0';
  const categoryColors = isDark ? CATEGORY_COLORS_DARK : CATEGORY_COLORS_LIGHT;

  const [range, setRange] = useState<DateRangePreset>('last_30_days');
  const now = useMemo(() => new Date(), []);

  const rangeMeta =
    ANALYTICS_RANGES.find((r) => r.value === range) ?? ANALYTICS_RANGES[1];
  const rangeLabel = translateRange(rangeMeta.value, lang);

  const periodTransactions = useMemo(
    () => filterTransactionsByRange(transactions, range, now),
    [transactions, range, now]
  );

  const summary = useMemo(
    () => calculateSummaryMetrics(transactions, periodTransactions),
    [transactions, periodTransactions]
  );

  const categoryBreakdown = useMemo(
    () => calculateCategoryBreakdown(periodTransactions, 'expense'),
    [periodTransactions]
  );

  const monthlySeries = useMemo(
    () => calculateMonthlySeries(transactions, now, 6, lang),
    [transactions, now, lang]
  );

  const dailySeries = useMemo(
    () => calculateDailySeries(transactions, now, 30, lang),
    [transactions, now, lang]
  );

  const activeDaysForAvg = useMemo(() => {
    if (range === 'this_month') return Math.max(1, now.getDate());
    return rangeMeta.days;
  }, [range, rangeMeta.days, now]);

  const avgDailySpend = useMemo(
    () => calculateAverageDailySpending(periodTransactions, activeDaysForAvg),
    [periodTransactions, activeDaysForAvg]
  );

  const expenseDonutSlices = useMemo<DonutSlice[]>(() => {
    if (categoryBreakdown.length === 0) return [];
    const top = categoryBreakdown.slice(0, 5).map((item, idx) => ({
      name: translateCategory(item.category, lang),
      value: item.amount,
      color: categoryColors[idx % categoryColors.length],
      percentage: item.percentage,
    }));
    if (categoryBreakdown.length > 5) {
      const rest = categoryBreakdown
        .slice(5)
        .reduce((sum, item) => sum + item.amount, 0);
      const total = categoryBreakdown.reduce((sum, item) => sum + item.amount, 0);
      top.push({
        name: translateCategory('Other', lang),
        value: rest,
        color: categoryColors[6],
        percentage: total > 0 ? Math.round((rest / total) * 1000) / 10 : 0,
      });
    }
    return top;
  }, [categoryBreakdown, lang, categoryColors]);

  const localizedBarData = useMemo(
    () =>
      categoryBreakdown.slice(0, 6).map((item) => ({
        ...item,
        categoryLabel: translateCategory(item.category, lang),
      })),
    [categoryBreakdown, lang]
  );

  const cashFlowSlices = useMemo<DonutSlice[]>(() => {
    const inc = summary.periodIncome;
    const exp = summary.periodExpenses;
    if (inc === 0 && exp === 0) return [];
    if (inc >= exp && inc > 0) {
      const retained = inc - exp;
      return [
        {
          name: t(lang, 'periodExpenses'),
          value: exp,
          color: slateHex,
          percentage: Math.round((exp / inc) * 1000) / 10,
        },
        {
          name: t(lang, 'retainedSavings'),
          value: retained,
          color: accentHex,
          percentage: Math.round((retained / inc) * 1000) / 10,
        },
      ];
    }
    const deficit = exp - inc;
    return [
      {
        name: t(lang, 'coveredByIncome'),
        value: inc,
        color: accentHex,
        percentage: exp > 0 ? Math.round((inc / exp) * 1000) / 10 : 0,
      },
      {
        name: t(lang, 'netDeficit'),
        value: deficit,
        color: dangerHex,
        percentage: exp > 0 ? Math.round((deficit / exp) * 1000) / 10 : 0,
      },
    ];
  }, [summary.periodIncome, summary.periodExpenses, lang, accentHex, dangerHex, slateHex]);

  const fmt = (val: number, signed = false, compact = false) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      signed,
      compact,
      lang,
    });

  const axisColor = isDark ? '#848E9A' : '#606873';
  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(17,19,21,0.065)';

  if (transactions.length === 0) {
    return (
      <div className="space-y-6">
        <div className="pb-5 border-b border-[var(--border)] space-y-1">
          <h2 className="page-title">{t(lang, 'analyticsTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
            {t(lang, 'analyticsSubtitle')}
          </p>
        </div>
        <div className="surface-panel">
          <EmptyState
            icon={<BarChart3 className="w-5 h-5" />}
            title={t(lang, 'noDataAnalyzeTitle')}
            description={t(lang, 'noDataAnalyzeDesc')}
            actionLabel={t(lang, 'addTransaction')}
            onAction={onOpenAddTransaction}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h2 className="page-title">{t(lang, 'analyticsTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
            {t(lang, 'analyticsSubtitle')}
          </p>
        </div>

        <div
          className="segmented-track flex-wrap self-start sm:self-auto"
          role="group"
          aria-label="Analytics timeframe"
        >
          {ANALYTICS_RANGES.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => setRange(opt.value)}
              className={`segmented-btn ${
                range === opt.value ? 'segmented-btn-active' : ''
              }`}
            >
              {translateRange(opt.value, lang)}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Hairline-Divided Analytical Metrics Band */}
      <section className="surface-panel overflow-hidden stagger-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 border-[var(--border)]">
          <div className="p-5 sm:border-e border-[var(--border)]">
            <span className="meta-label">{t(lang, 'avgDailySpend')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="mt-2.5 text-xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight rtl:text-start"
            >
              {fmt(avgDailySpend)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t(lang, 'overDaysPrefix')} {activeDaysForAvg} {t(lang, 'daysWord')} ({rangeLabel})
            </p>
          </div>

          <div className="p-5 lg:border-e border-[var(--border)]">
            <span className="meta-label">{t(lang, 'highestCat')}</span>
            <p className="mt-2.5 text-xl font-semibold text-[var(--text-primary)] truncate tracking-tight">
              {categoryBreakdown[0]
                ? translateCategory(categoryBreakdown[0].category, lang)
                : t(lang, 'noneWord')}
            </p>
            <p className="mt-1 text-xs font-mono-num text-[var(--text-muted)]">
              {categoryBreakdown[0] ? (
                <span dir={lang === 'ar' ? 'rtl' : 'ltr'} className="inline-block">
                  {fmt(categoryBreakdown[0].amount)} · {categoryBreakdown[0].percentage}%
                </span>
              ) : (
                t(lang, 'noExpensesRangeShort')
              )}
            </p>
          </div>

          <div className="p-5 sm:border-t lg:border-t-0 sm:border-e border-[var(--border)]">
            <span className="meta-label">{t(lang, 'periodTotalOutflows')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="mt-2.5 text-xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight rtl:text-start"
            >
              {fmt(summary.periodExpenses)}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {t(lang, 'acrossWord')} {categoryBreakdown.length} {t(lang, 'categoriesWord')}
            </p>
          </div>

          <div className="p-5 sm:border-t lg:border-t-0">
            <span className="meta-label">{t(lang, 'periodNetSavings')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className={`mt-2.5 text-xl font-semibold font-mono-num tracking-tight rtl:text-start ${
                summary.periodSavings >= 0
                  ? 'text-[var(--positive)]'
                  : 'text-[var(--danger)]'
              }`}
            >
              {fmt(summary.periodSavings, true)}
            </p>
            <p className="mt-1 text-xs font-mono-num text-[var(--text-muted)]">
              {t(lang, 'retentionRate')} {settings.showBalances ? `${summary.savingsRate}%` : '••%'}
            </p>
          </div>
        </div>
      </section>

      {/* Row 1: Monthly Trends + Expense Distribution */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 stagger-2">
        <div className="lg:col-span-7 surface-panel p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="section-title">{t(lang, 'monthlyTrends')}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'monthlyTrendsSub')}
            </p>
          </div>
          <div dir="ltr" className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlySeries}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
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
                  width={56}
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
                <Line
                  type="monotone"
                  dataKey="income"
                  name={t(lang, 'incomeLabel')}
                  stroke={accentHex}
                  strokeWidth={2.25}
                  dot={{ r: 3, fill: accentHex, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: accentHex, stroke: isDark ? '#0E1116' : '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="expenses"
                  name={t(lang, 'expensesLabel')}
                  stroke={dangerHex}
                  strokeWidth={2.25}
                  dot={{ r: 3, fill: dangerHex, strokeWidth: 0 }}
                  activeDot={{ r: 5, fill: dangerHex, stroke: isDark ? '#0E1116' : '#FFFFFF', strokeWidth: 2 }}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 surface-panel p-5 sm:p-6 flex flex-col justify-between">
          <div className="mb-4">
            <h3 className="section-title">{t(lang, 'expenseDistribution')}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'expenseDistSub')} ({rangeLabel})
            </p>
          </div>
          {expenseDonutSlices.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-12 text-center">
              {t(lang, 'noExpenseTimeframe')}
            </p>
          ) : (
            <div className="my-auto">
              <RoundDonutChart
                slices={expenseDonutSlices}
                centerLabel={t(lang, 'totalSpent')}
                centerValue={fmt(summary.periodExpenses, false, true)}
                showBalances={settings.showBalances}
                currencyStyle={settings.currencyStyle}
                lang={lang}
                heightClass="h-52"
                innerRadius={52}
                outerRadius={72}
              />
            </div>
          )}
        </div>
      </section>

      {/* Row 2: Spending by Category + Cash Flow Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 stagger-3">
        <div className="lg:col-span-7 surface-panel p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="section-title">{t(lang, 'spendingByCat')}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'spendingByCatSub')} ({rangeLabel})
            </p>
          </div>
          {localizedBarData.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-12 text-center">
              {t(lang, 'noExpenseTimeframe')}
            </p>
          ) : (
            <div dir="ltr" className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={localizedBarData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={gridColor} />
                  <XAxis
                    type="number"
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) =>
                      settings.showBalances
                        ? v >= 1000
                          ? `${Math.round(v / 1000)}K`
                          : String(v)
                        : '••'
                    }
                  />
                  <YAxis
                    type="category"
                    dataKey="categoryLabel"
                    width={162}
                    tick={{ fill: axisColor, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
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
                  <Bar
                    dataKey="amount"
                    name={t(lang, 'spentSeries')}
                    radius={[0, 6, 6, 0]}
                    maxBarSize={22}
                    isAnimationActive={false}
                  >
                    {localizedBarData.map((_, index) => (
                      <Cell
                        key={`cat-cell-${index}`}
                        fill={categoryColors[index % categoryColors.length]}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 surface-panel p-5 sm:p-6 flex flex-col justify-between">
          <div className="mb-4">
            <h3 className="section-title">{t(lang, 'incomeOutflowSplit')}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'incomeOutflowSub')} ({rangeLabel})
            </p>
          </div>
          {cashFlowSlices.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] py-12 text-center">
              {t(lang, 'noCashflowTimeframe')}
            </p>
          ) : (
            <div className="my-auto">
              <RoundDonutChart
                slices={cashFlowSlices}
                centerLabel={
                  summary.periodIncome >= summary.periodExpenses
                    ? t(lang, 'periodIncome')
                    : t(lang, 'totalOutflows')
                }
                centerValue={fmt(
                  Math.max(summary.periodIncome, summary.periodExpenses),
                  false,
                  true
                )}
                showBalances={settings.showBalances}
                currencyStyle={settings.currencyStyle}
                lang={lang}
                heightClass="h-52"
                innerRadius={52}
                outerRadius={72}
              />
            </div>
          )}
        </div>
      </section>

      {/* Row 3: Daily Patterns + Net Savings Trend */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 surface-panel p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="section-title">{t(lang, 'dailyPatterns')}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'dailyPatternsSub')}
            </p>
          </div>
          <div dir="ltr" className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: axisColor, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  interval={4}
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
                    radius: 4,
                  }}
                  content={
                    <ChartTooltip
                      showBalances={settings.showBalances}
                      currencyStyle={settings.currencyStyle}
                      lang={lang}
                    />
                  }
                />
                <Bar
                  dataKey="expenses"
                  name={t(lang, 'dailySpendSeries')}
                  fill={infoHex}
                  radius={[5, 5, 0, 0]}
                  maxBarSize={14}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 surface-panel p-5 sm:p-6">
          <div className="mb-5">
            <h3 className="section-title">{t(lang, 'netSavingsTrend')}</h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'netSavingsTrendSub')}
            </p>
          </div>
          <div dir="ltr" className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="analyticsSaveGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accentHex} stopOpacity={isDark ? 0.30 : 0.24} />
                    <stop offset="55%" stopColor={accentHex} stopOpacity={isDark ? 0.08 : 0.06} />
                    <stop offset="100%" stopColor={accentHex} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={gridColor} />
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
                  width={56}
                  tickFormatter={(v) =>
                    settings.showBalances
                      ? Math.abs(v) >= 1000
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
                  dataKey="savings"
                  name={t(lang, 'netSavings')}
                  stroke={accentHex}
                  strokeWidth={2.25}
                  activeDot={{ r: 5, fill: accentHex, stroke: isDark ? '#0E1116' : '#FFFFFF', strokeWidth: 2 }}
                  fill="url(#analyticsSaveGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Ranked Categories */}
      <section className="surface-panel overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-[var(--border)]">
          <h3 className="section-title">{t(lang, 'rankedCategories')}</h3>
          <p className="text-xs text-[var(--text-muted)] mt-0.5">
            {t(lang, 'rankedSub')} {rangeLabel}
          </p>
        </div>
        {categoryBreakdown.length === 0 ? (
          <p className="p-6 text-xs text-[var(--text-muted)]">{t(lang, 'noExpensesRange')}</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {categoryBreakdown.map((item, idx) => (
              <div
                key={item.category}
                className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-hover)] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <span className="text-xs font-mono-num text-[var(--text-muted)] w-6 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                        {translateCategory(item.category, lang)}
                      </span>
                      <span className="text-xs text-[var(--text-muted)] font-mono-num shrink-0">
                        {item.count}{' '}
                        {item.count === 1 ? t(lang, 'entrySingular') : t(lang, 'entries')} ·{' '}
                        {item.percentage}%
                      </span>
                    </div>
                    <div className="h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full animate-progress-fill transition-transform duration-500"
                        style={{
                          width: `${item.percentage}%`,
                          backgroundColor: categoryColors[idx % categoryColors.length],
                        }}
                      />
                    </div>
                  </div>
                </div>
                <span
                  dir={lang === 'ar' ? 'rtl' : 'ltr'}
                  className="text-[13px] font-mono-num font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  {fmt(item.amount)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
