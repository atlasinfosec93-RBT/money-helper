import React, { useMemo, useState } from 'react';
import { Pencil, Plus, Target, Trash2 } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  type AppSettings,
  type Budget,
  type Transaction,
} from '../../types/finance';
import { calculateBudgetStatuses } from '../../utils/calculations';
import {
  formatDZD,
  formatMonthLabel,
  parseDZDInput,
  toYearMonth,
} from '../../utils/formatters';
import { t, translateCategory } from '../../utils/i18n';
import { ConfirmDialog, EmptyState, Modal } from '../ui/Primitives';
import { CategoryIcon } from '../ui/CategoryIcon';
import { AlgerianPayAllocator } from '../budgets/AlgerianPayAllocator';

interface BudgetsViewProps {
  budgets: Budget[];
  transactions: Transaction[];
  settings: AppSettings;
  onSaveBudget: (data: {
    id?: string;
    category: string;
    limit: number;
    month: string;
  }) => void;
  onDeleteBudget: (id: string) => void;
  onApplyPayPlan: (
    allocations: { category: string; limit: number }[],
    month: string,
    options?: { recordPayAmount?: number }
  ) => void;
}

export function BudgetsView({
  budgets,
  transactions,
  settings,
  onSaveBudget,
  onDeleteBudget,
  onApplyPayPlan,
}: BudgetsViewProps) {
  const lang = settings.language;
  const [selectedMonth, setSelectedMonth] = useState(() =>
    toYearMonth(new Date())
  );
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Budget | null>(null);

  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [limitRaw, setLimitRaw] = useState('');
  const [formMonth, setFormMonth] = useState(selectedMonth);
  const [formError, setFormError] = useState('');

  const statuses = useMemo(
    () => calculateBudgetStatuses(budgets, transactions, selectedMonth),
    [budgets, transactions, selectedMonth]
  );

  const totals = useMemo(() => {
    let totalLimit = 0;
    let totalSpent = 0;
    let exceededCount = 0;
    for (const s of statuses) {
      totalLimit += s.budget.limit;
      totalSpent += s.spent;
      if (s.state === 'exceeded') exceededCount++;
    }
    return {
      totalLimit,
      totalSpent,
      remaining: totalLimit - totalSpent,
      exceededCount,
    };
  }, [statuses]);

  const fmt = (val: number) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      lang,
    });

  const openCreateModal = () => {
    setEditingBudget(null);
    const usedCategories = new Set(statuses.map((s) => s.budget.category));
    const available =
      EXPENSE_CATEGORIES.find((c) => !usedCategories.has(c)) ??
      EXPENSE_CATEGORIES[0];
    setCategory(available);
    setLimitRaw('');
    setFormMonth(selectedMonth);
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (b: Budget) => {
    setEditingBudget(b);
    setCategory(b.category);
    setLimitRaw(String(Math.round(b.limit)));
    setFormMonth(b.month);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedLimit = parseDZDInput(limitRaw);
    if (parsedLimit === null) {
      setFormError(
        lang === 'fr'
          ? 'Entrez un plafond entier valide supérieur à 0 DZD.'
          : lang === 'ar'
            ? 'أدخل سقفاً صحيحاً أكبر من 0 دج.'
            : 'Enter a valid whole-number limit greater than 0 DZD.'
      );
      return;
    }
    if (!formMonth || !/^\d{4}-\d{2}$/.test(formMonth)) {
      setFormError(
        lang === 'fr'
          ? 'Sélectionnez un mois valide.'
          : lang === 'ar'
            ? 'اختر شهراً صالحاً.'
            : 'Select a valid budget month.'
      );
      return;
    }

    onSaveBudget({
      id: editingBudget?.id,
      category,
      limit: parsedLimit,
      month: formMonth,
    });
    setSelectedMonth(formMonth);
    setModalOpen(false);
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h2 className="page-title">{t(lang, 'budgetsTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
            {t(lang, 'budgetsSubtitle')}{' '}
            <span className="font-medium text-[var(--text-primary)]">
              {formatMonthLabel(selectedMonth, lang)}
            </span>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <label htmlFor="budget-month-filter" className="sr-only">
            {t(lang, 'monthWord')}
          </label>
          <input
            id="budget-month-filter"
            type="month"
            dir="ltr"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="input-field w-auto py-1.5 px-3 text-xs font-mono-num"
          />
          <button type="button" onClick={openCreateModal} className="btn-primary">
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'createBudget')}</span>
          </button>
        </div>
      </div>

      {/* Unified Hairline Budget Summary Strip */}
      <section className="surface-panel overflow-hidden stagger-1">
        <div className="grid grid-cols-2 lg:grid-cols-4 border-[var(--border)]">
          <div className="p-4 sm:p-5 border-b border-e lg:border-b-0 border-[var(--border)]">
            <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'totalBudgeted')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight rtl:text-start whitespace-nowrap"
            >
              {fmt(totals.totalLimit)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
              {statuses.length}{' '}
              {statuses.length === 1
                ? t(lang, 'categoryWord')
                : t(lang, 'categoriesWord')}
            </p>
          </div>

          <div className="p-4 sm:p-5 border-b lg:border-b-0 lg:border-e border-[var(--border)]">
            <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'spentAgainst')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight rtl:text-start whitespace-nowrap"
            >
              {fmt(totals.totalSpent)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
              {t(lang, 'trackedIn')} {formatMonthLabel(selectedMonth, lang)}
            </p>
          </div>

          <div className="p-4 sm:p-5 border-e border-[var(--border)]">
            <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'remainingAllowance')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className={`mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num tracking-tight rtl:text-start whitespace-nowrap ${
                totals.remaining >= 0
                  ? 'text-[var(--positive)]'
                  : 'text-[var(--danger)]'
              }`}
            >
              {fmt(totals.remaining)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
              {totals.remaining >= 0
                ? t(lang, 'availableHeadroom')
                : t(lang, 'overCombinedCaps')}
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'exceededBudgets')}</span>
            <p
              className={`mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num tracking-tight whitespace-nowrap ${
                totals.exceededCount > 0
                  ? 'text-[var(--danger)]'
                  : 'text-[var(--text-primary)]'
              }`}
            >
              {totals.exceededCount}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
              {totals.exceededCount === 0
                ? t(lang, 'allWithinLimit')
                : t(lang, 'requiresAttention')}
            </p>
          </div>
        </div>
      </section>

      {/* Algerian Pay Auto-Allocator */}
      <AlgerianPayAllocator
        selectedMonth={selectedMonth}
        settings={settings}
        onApplyPlan={onApplyPayPlan}
      />

      {/* Budget Cards Grid */}
      {statuses.length === 0 ? (
        <div className="surface-panel">
          <EmptyState
            icon={<Target className="w-5 h-5" />}
            title={`${t(lang, 'noBudgetsSetTitle')} ${formatMonthLabel(selectedMonth, lang)}`}
            description={t(lang, 'noBudgetsSetDesc')}
            actionLabel={t(lang, 'createBudget')}
            onAction={openCreateModal}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {statuses.map((s) => {
            const catLabel = translateCategory(s.budget.category, lang);
            const barColor =
              s.state === 'exceeded'
                ? 'bg-[var(--danger)]'
                : s.state === 'warning'
                  ? 'bg-[var(--warning)]'
                  : 'bg-gradient-to-r from-[var(--accent)] to-[var(--accent-end)]';
            const stateText =
              s.state === 'exceeded'
                ? t(lang, 'exceeded')
                : s.state === 'warning'
                  ? t(lang, 'nearLimit')
                  : t(lang, 'onTrack');
            const stateColor =
              s.state === 'exceeded'
                ? 'text-[var(--danger)]'
                : s.state === 'warning'
                  ? 'text-[var(--warning)]'
                  : 'text-[var(--positive)]';

            return (
              <div key={s.budget.id} className="surface-panel p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <CategoryIcon
                      category={s.budget.category}
                      type="expense"
                      size="sm"
                    />
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                        {catLabel}
                      </h3>
                      <p className={`text-xs font-medium mt-0.5 ${stateColor}`}>
                        {stateText} · {s.utilization}% {t(lang, 'usedWord')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(s.budget)}
                      aria-label={`${t(lang, 'edit')} ${catLabel}`}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(s.budget)}
                      aria-label={`${t(lang, 'delete')} ${catLabel}`}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="h-[5px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className={`h-full rounded-full animate-progress-fill transition-transform duration-500 ${barColor}`}
                      style={{ width: `${Math.min(100, s.utilization)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-[var(--text-muted)]">
                      {t(lang, 'spentLabel')}{' '}
                      <strong
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className="inline-block text-[var(--text-primary)] font-semibold"
                      >
                        {fmt(s.spent)}
                      </strong>
                    </span>
                    <span className="text-[var(--text-muted)]">
                      {t(lang, 'capLabel')}{' '}
                      <strong
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className="inline-block text-[var(--text-primary)] font-semibold"
                      >
                        {fmt(s.budget.limit)}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">
                    {s.remaining >= 0
                      ? t(lang, 'remainingLabel')
                      : t(lang, 'exceededByLabel')}
                  </span>
                  <span
                    dir={lang === 'ar' ? 'rtl' : 'ltr'}
                    className={`font-mono-num font-semibold ${
                      s.remaining >= 0
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--danger)]'
                    }`}
                  >
                    {fmt(Math.abs(s.remaining))}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Budget Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingBudget
            ? t(lang, 'editCategoryBudget')
            : t(lang, 'createMonthlyBudget')
        }
        subtitle={t(lang, 'budgetModalSub')}
      >
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="budget-category"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              {t(lang, 'expenseCategory')}
            </label>
            <select
              id="budget-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="input-field"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {translateCategory(c, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="budget-limit"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                {t(lang, 'monthlyLimitDzd')}
              </label>
              <input
                id="budget-limit"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={limitRaw}
                onChange={(e) => {
                  setLimitRaw(e.target.value);
                  setFormError('');
                }}
                placeholder="30000"
                className="input-field font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="budget-month"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                {t(lang, 'monthWord')}
              </label>
              <input
                id="budget-month"
                type="month"
                dir="ltr"
                value={formMonth}
                onChange={(e) => {
                  setFormMonth(e.target.value);
                  setFormError('');
                }}
                className="input-field font-mono-num"
              />
            </div>
          </div>

          {formError && <p className="text-xs text-[var(--danger)]">{formError}</p>}

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[var(--border)]">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {editingBudget ? t(lang, 'saveBudget') : t(lang, 'createBudget')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteBudget(deleteTarget.id);
        }}
        title={t(lang, 'deleteBudgetTitle')}
        message={
          deleteTarget
            ? lang === 'fr'
              ? `Supprimer le budget ${translateCategory(deleteTarget.category, lang)} pour ${formatMonthLabel(deleteTarget.month, lang)} ? Vos transactions restent intactes.`
              : lang === 'ar'
                ? `حذف ميزانية ${translateCategory(deleteTarget.category, lang)} لشهر ${formatMonthLabel(deleteTarget.month, lang)}؟ لن يتم حذف معاملاتك.`
                : `Delete the ${deleteTarget.category} budget for ${formatMonthLabel(deleteTarget.month, lang)}? Your underlying transactions will not be deleted.`
            : ''
        }
        confirmLabel={t(lang, 'deleteBudgetTitle')}
        cancelLabel={t(lang, 'cancel')}
      />
    </div>
  );
}
