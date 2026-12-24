import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, Sparkles } from 'lucide-react';
import type { AppSettings } from '../../types/finance';
import {
  calculateAlgerianPayAllocation,
  loadAllocatorProfile,
  saveAllocatorProfile,
  type AllocatorProfile,
  type CityTier,
  type DebtMode,
  type HouseholdSize,
  type HousingMode,
  type TransportMode,
} from '../../utils/algerianAllocator';
import {
  formatDZD,
  formatMonthLabel,
  getCurrencyUnit,
  parseDZDInput,
} from '../../utils/formatters';
import { t, translateCategory, type TranslationKey } from '../../utils/i18n';
import { RoundDonutChart, type DonutSlice } from '../charts/RoundDonutChart';

const QUICK_SETUPS: Array<{
  id: string;
  labelKey: TranslationKey;
  patch: Omit<AllocatorProfile, 'monthlyPay'>;
}> = [
  {
    id: 'avg-no-rent',
    labelKey: 'setupAvgNoRent',
    patch: {
      housing: 'living_family',
      household: 'single',
      transport: 'public',
      city: 'algiers_oran',
      debtMode: 'standard',
    },
  },
  {
    id: 'family-no-rent',
    labelKey: 'setupFamilyNoRent',
    patch: {
      housing: 'living_family',
      household: 'family',
      transport: 'car',
      city: 'regional',
      debtMode: 'standard',
    },
  },
  {
    id: 'debt-free',
    labelKey: 'setupDebtFree',
    patch: {
      housing: 'living_family',
      household: 'single',
      transport: 'public',
      city: 'algiers_oran',
      debtMode: 'none',
    },
  },
  {
    id: 'single-rent',
    labelKey: 'setupSingleRent',
    patch: {
      housing: 'rent_studio',
      household: 'single',
      transport: 'public',
      city: 'algiers_oran',
      debtMode: 'none',
    },
  },
];

const PAY_PRESETS = [45000, 65000, 85000, 120000, 165000];

interface AlgerianPayAllocatorProps {
  selectedMonth: string;
  settings: AppSettings;
  onApplyPlan: (
    allocations: { category: string; limit: number }[],
    month: string,
    options?: { recordPayAmount?: number }
  ) => void;
}

export function AlgerianPayAllocator({
  selectedMonth,
  settings,
  onApplyPlan,
}: AlgerianPayAllocatorProps) {
  const lang = settings.language;
  const isDark = settings.theme === 'dark';
  const [profile, setProfile] = useState<AllocatorProfile>(() =>
    loadAllocatorProfile()
  );
  const [payInput, setPayInput] = useState(() =>
    String(loadAllocatorProfile().monthlyPay)
  );
  const [payError, setPayError] = useState('');

  useEffect(() => {
    saveAllocatorProfile(profile);
  }, [profile]);

  const plan = useMemo(
    () => calculateAlgerianPayAllocation(profile, lang),
    [profile, lang]
  );

  const fmt = (val: number) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      lang,
    });

  const handlePayChange = (raw: string) => {
    const cleanedLeadingZero = raw.replace(/^0+(?=\d)/, '');
    setPayInput(cleanedLeadingZero);

    const trimmed = cleanedLeadingZero.replace(/[\s,]/g, '').trim();
    if (trimmed === '' || trimmed === '0') {
      setPayError('');
      setProfile((prev) => ({ ...prev, monthlyPay: 0 }));
      return;
    }

    const parsed = parseDZDInput(cleanedLeadingZero);
    if (parsed === null || parsed < 5000) {
      setPayError(t(lang, 'enterPayFirstErr'));
      return;
    }
    setPayError('');
    setProfile((prev) => ({ ...prev, monthlyPay: parsed }));
  };

  const handlePresetClick = (amount: number) => {
    setPayInput(String(amount));
    setPayError('');
    setProfile((prev) => ({ ...prev, monthlyPay: amount }));
  };

  const handleApply = (includeIncomeLog: boolean) => {
    const parsed = parseDZDInput(payInput);
    if (parsed === null || parsed < 5000) {
      setPayError(t(lang, 'enterPayFirstErr'));
      return;
    }
    onApplyPlan(
      plan.allocations.map((a) => ({
        category: a.category,
        limit: a.amount,
      })),
      selectedMonth,
      includeIncomeLog ? { recordPayAmount: plan.monthlyPay } : undefined
    );
  };

  const donutSlices = useMemo<DonutSlice[]>(() => {
    const total = plan.monthlyPay;
    if (total <= 0) return [];
    return [
      {
        name: t(lang, 'essentialsWord'),
        value: plan.essentialTotal,
        color: isDark ? '#6DA1CE' : '#335C81',
        percentage: Math.round((plan.essentialTotal / total) * 1000) / 10,
      },
      {
        name: t(lang, 'lifestyleWord'),
        value: plan.lifestyleTotal,
        color: isDark ? '#C9A96E' : '#A26B18',
        percentage: Math.round((plan.lifestyleTotal / total) * 1000) / 10,
      },
      {
        name: t(lang, 'savingsWord'),
        value: plan.recommendedSavings,
        color: isDark ? '#34D399' : '#066C52',
        percentage: Math.round((plan.recommendedSavings / total) * 1000) / 10,
      },
    ];
  }, [plan, lang, isDark]);

  const activeDebtMode: DebtMode =
    profile.debtMode ?? (profile.housing === 'living_family' ? 'standard' : 'none');
  const canApply = plan.monthlyPay >= 5000;

  return (
    <section
      aria-label={t(lang, 'payAllocatorTitle')}
      className="surface-panel overflow-hidden stagger-2"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h3 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
            {t(lang, 'payAllocatorTitle')}
          </h3>
          <p className="text-xs text-[var(--text-muted)] max-w-2xl leading-relaxed">
            {t(lang, 'payAllocatorSub')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!canApply}
            onClick={() => handleApply(false)}
            className="btn-primary text-xs py-2"
          >
            <Check className="w-3.5 h-3.5" />
            <span>
              {t(lang, 'applyBudgets')} ({formatMonthLabel(selectedMonth, lang)})
            </span>
          </button>
          <button
            type="button"
            disabled={!canApply}
            onClick={() => handleApply(true)}
            className="btn-secondary text-xs py-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>{t(lang, 'logPayAndApply')}</span>
          </button>
        </div>
      </div>

      {/* Split Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-5 p-5 sm:p-6 space-y-5">
          <div>
            <label
              htmlFor="allocator-pay-input"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              {t(lang, 'monthlyPayDzd')}
            </label>
            <div dir="ltr" className="relative">
              <input
                id="allocator-pay-input"
                type="text"
                inputMode="numeric"
                value={payInput}
                onChange={(e) => handlePayChange(e.target.value)}
                placeholder="85000"
                className="input-field pe-14 ps-3.5 py-2.5 text-base font-mono-num font-semibold"
              />
              <span className="absolute end-3.5 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[var(--text-muted)] pointer-events-none">
                {getCurrencyUnit(lang)}
              </span>
            </div>
            {payError && <p className="mt-1.5 text-xs text-[var(--danger)]">{payError}</p>}

            <div className="mt-2.5 grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5">
              {PAY_PRESETS.map((amt) => {
                const active = profile.monthlyPay === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => handlePresetClick(amt)}
                    className={`px-2.5 py-2 sm:py-1 text-[11px] font-mono-num font-medium rounded-[var(--radius-sm)] border transition-colors ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {amt.toLocaleString('en-US')}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t(lang, 'quickLifeSetup')}
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {QUICK_SETUPS.map((setup) => {
                const isActive =
                  profile.housing === setup.patch.housing &&
                  profile.household === setup.patch.household &&
                  profile.transport === setup.patch.transport &&
                  profile.city === setup.patch.city &&
                  activeDebtMode === setup.patch.debtMode;
                return (
                  <button
                    key={setup.id}
                    type="button"
                    onClick={() => setProfile((prev) => ({ ...prev, ...setup.patch }))}
                    className={`px-2.5 py-2 text-[11px] font-medium text-center rounded-[var(--radius-sm)] border transition-colors ${
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {t(lang, setup.labelKey)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="allocator-housing"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                {t(lang, 'housingLabel')}
              </label>
              <select
                id="allocator-housing"
                value={profile.housing}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, housing: e.target.value as HousingMode }))
                }
                className="input-field py-2 text-xs"
              >
                <option value="living_family">{t(lang, 'optLivingFamily')}</option>
                <option value="rent_studio">{t(lang, 'optRentStudio')}</option>
                <option value="rent_family">{t(lang, 'optRentFamily')}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="allocator-debt"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                {t(lang, 'debtLabel')}
              </label>
              <select
                id="allocator-debt"
                value={activeDebtMode}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, debtMode: e.target.value as DebtMode }))
                }
                className="input-field py-2 text-xs"
              >
                <option value="standard">{t(lang, 'optDebtStandard')}</option>
                <option value="heavy">{t(lang, 'optDebtHeavy')}</option>
                <option value="none">{t(lang, 'optDebtNone')}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="allocator-household"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                {t(lang, 'householdLabel')}
              </label>
              <select
                id="allocator-household"
                value={profile.household}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, household: e.target.value as HouseholdSize }))
                }
                className="input-field py-2 text-xs"
              >
                <option value="single">{t(lang, 'optSingle')}</option>
                <option value="couple">{t(lang, 'optCouple')}</option>
                <option value="family">{t(lang, 'optFamily')}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="allocator-transport"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                {t(lang, 'transportLabel')}
              </label>
              <select
                id="allocator-transport"
                value={profile.transport}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, transport: e.target.value as TransportMode }))
                }
                className="input-field py-2 text-xs"
              >
                <option value="public">{t(lang, 'optPublic')}</option>
                <option value="car">{t(lang, 'optCar')}</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="allocator-city"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
              >
                {t(lang, 'cityLabel')}
              </label>
              <select
                id="allocator-city"
                value={profile.city}
                onChange={(e) =>
                  setProfile((p) => ({ ...p, city: e.target.value as CityTier }))
                }
                className="input-field py-2 text-xs"
              >
                <option value="algiers_oran">{t(lang, 'optAlgiersOran')}</option>
                <option value="regional">{t(lang, 'optRegional')}</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-[var(--border)] space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[var(--text-muted)]">
                {t(lang, 'essentialsLifestyleSavings')}
              </span>
              <span
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="font-mono-num font-semibold text-[var(--text-primary)]"
              >
                {fmt(plan.monthlyPay)}
              </span>
            </div>

            <RoundDonutChart
              slices={donutSlices}
              centerLabel={t(lang, 'monthlyPayLabel')}
              centerValue={fmt(plan.monthlyPay)}
              showBalances={settings.showBalances}
              currencyStyle={settings.currencyStyle}
              lang={lang}
              heightClass="h-40"
              innerRadius={46}
              outerRadius={66}
              layout="stacked"
            />
          </div>

          {plan.tightBudgetWarning && (
            <div className="flex items-start gap-2.5 pt-3 border-t border-[var(--border)] text-xs text-[var(--warning)]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{plan.tightBudgetWarning}</p>
            </div>
          )}
        </div>

        {/* Category Allocation Ledger */}
        <div className="lg:col-span-7 border-t lg:border-t-0 lg:border-s border-[var(--border)] divide-y divide-[var(--border)] flex flex-col justify-between">
          {plan.allocations.map((item) => (
            <div
              key={item.category}
              className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--surface-hover)] transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-medium text-[var(--text-primary)]">
                    {translateCategory(item.category, lang)}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {item.tier === 'essential'
                      ? t(lang, 'essentialWord')
                      : t(lang, 'lifestyleWord')}{' '}
                    · {item.sharePct}%
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                  {item.rationale}
                </p>
              </div>
              <span
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="text-[13px] font-mono-num font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0"
              >
                {fmt(item.amount)}
              </span>
            </div>
          ))}

          {/* Monthly Savings Reserve Row */}
          <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-4 bg-[var(--accent-soft)]">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[13px] font-semibold text-[var(--accent)]">
                  {t(lang, 'monthlySavingsReserve')}
                </span>
                <span className="text-[11px] font-mono-num text-[var(--accent)]">
                  {plan.savingsPct}% {t(lang, 'ofPayWord')}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                {t(lang, 'savingsReserveDesc')}
              </p>
            </div>
            <span
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="text-sm font-mono-num font-semibold text-[var(--accent)] whitespace-nowrap shrink-0"
            >
              {fmt(plan.recommendedSavings)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
