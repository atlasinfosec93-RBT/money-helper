import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type AppSettings,
  type Transaction,
  type TransactionType,
} from '../../types/finance';
import { filterAndSortTransactions } from '../../utils/calculations';
import { formatDZD, formatDisplayDate, formatShortDate } from '../../utils/formatters';
import { t, translateCategory } from '../../utils/i18n';
import { ConfirmDialog, EmptyState } from '../ui/Primitives';
import { CategoryIcon } from '../ui/CategoryIcon';

interface TransactionsViewProps {
  transactions: Transaction[];
  settings: AppSettings;
  onOpenAdd: () => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
}

const PAGE_SIZE = 10;

export function TransactionsView({
  transactions,
  settings,
  onOpenAdd,
  onEdit,
  onDelete,
}: TransactionsViewProps) {
  const lang = settings.language;
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | TransactionType>('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<'date' | 'amount'>('date');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState<Transaction | null>(null);

  const availableCategories = useMemo(() => {
    const base =
      typeFilter === 'income'
        ? [...INCOME_CATEGORIES]
        : typeFilter === 'expense'
          ? [...EXPENSE_CATEGORIES]
          : [...INCOME_CATEGORIES, ...EXPENSE_CATEGORIES];
    const extra = transactions
      .map((t) => t.category)
      .filter((c) => !base.includes(c as never));
    return Array.from(new Set([...base, ...extra]));
  }, [transactions, typeFilter]);

  const filtered = useMemo(
    () =>
      filterAndSortTransactions(transactions, {
        search,
        type: typeFilter,
        category: categoryFilter,
        dateFrom,
        dateTo,
        sortBy,
        sortDir,
      }),
    [transactions, search, typeFilter, categoryFilter, dateFrom, dateTo, sortBy, sortDir]
  );

  const filteredTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const t of filtered) {
      if (t.type === 'income') income += Math.round(t.amount);
      else expense += Math.round(t.amount);
    }
    return { income, expense, net: income - expense };
  }, [filtered]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginated = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const hasActiveFilters =
    search.trim() !== '' ||
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '';

  const resetFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setCategoryFilter('all');
    setDateFrom('');
    setDateTo('');
    setPage(1);
  };

  const toggleSort = (field: 'date' | 'amount') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortBy(field);
      setSortDir('desc');
    }
    setPage(1);
  };

  const fmt = (val: number, signed = false) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      signed,
      lang,
    });

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h2 className="page-title">{t(lang, 'ledgerTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
            {t(lang, 'ledgerSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenAdd}
          className="btn-secondary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 text-[var(--accent)]" />
          <span>{t(lang, 'newEntry')}</span>
        </button>
      </div>

      {/* Filters Toolbar */}
      <div className="surface-panel p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-4 relative">
            <label htmlFor="tx-search" className="sr-only">
              {t(lang, 'searchPlaceholder')}
            </label>
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="tx-search"
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t(lang, 'searchPlaceholder')}
              className="input-field ps-9 py-2 text-xs sm:text-[13px]"
            />
          </div>

          <div
            className="md:col-span-3 segmented-track w-full"
            role="group"
            aria-label="Filter by transaction type"
          >
            {(['all', 'expense', 'income'] as const).map((typeKey) => {
              const labelKey =
                typeKey === 'all'
                  ? 'filterAll'
                  : typeKey === 'expense'
                    ? 'filterExpense'
                    : 'filterIncome';
              return (
                <button
                  key={typeKey}
                  type="button"
                  onClick={() => {
                    setTypeFilter(typeKey);
                    setCategoryFilter('all');
                    setPage(1);
                  }}
                  className={`flex-1 segmented-btn py-1.5 ${
                    typeFilter === typeKey ? 'segmented-btn-active' : ''
                  }`}
                >
                  {t(lang, labelKey)}
                </button>
              );
            })}
          </div>

          <div className="md:col-span-3">
            <label htmlFor="tx-filter-category" className="sr-only">
              {t(lang, 'colCategory')}
            </label>
            <select
              id="tx-filter-category"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="input-field py-2 text-xs sm:text-[13px]"
            >
              <option value="all">{t(lang, 'allCategories')}</option>
              {availableCategories.map((c) => (
                <option key={c} value={c}>
                  {translateCategory(c, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => toggleSort('date')}
              className={`flex-1 btn-secondary py-2 px-2.5 text-xs ${
                sortBy === 'date'
                  ? 'bg-[var(--surface-elevated)] border-[var(--border-strong)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <span>{t(lang, 'sortDate')}</span>
              <ArrowDownUp className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => toggleSort('amount')}
              className={`flex-1 btn-secondary py-2 px-2.5 text-xs ${
                sortBy === 'amount'
                  ? 'bg-[var(--surface-elevated)] border-[var(--border-strong)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <span>{t(lang, 'sortAmount')}</span>
              <ArrowDownUp className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Date Range & Filtered Totals */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-[var(--border)]">
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-end sm:items-center gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
              <label htmlFor="tx-date-from" className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                {t(lang, 'from')}
              </label>
              <input
                id="tx-date-from"
                type="date"
                dir="ltr"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="input-field w-full sm:w-auto py-1.5 sm:py-1 px-2.5 text-xs font-mono-num"
              />
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
              <label htmlFor="tx-date-to" className="text-[11px] sm:text-xs text-[var(--text-muted)]">
                {t(lang, 'to')}
              </label>
              <input
                id="tx-date-to"
                type="date"
                dir="ltr"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="input-field w-full sm:w-auto py-1.5 sm:py-1 px-2.5 text-xs font-mono-num"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="col-span-2 sm:col-span-1 justify-self-start btn-ghost py-1.5 px-2 text-xs"
              >
                <X className="w-3.5 h-3.5" />
                <span>{t(lang, 'clearFilters')}</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="font-mono-num">
              {filtered.length} {t(lang, 'matching')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t(lang, 'inShort')}{' '}
              <strong
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="inline-block font-mono-num text-[var(--positive)] font-semibold"
              >
                {fmt(filteredTotals.income)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t(lang, 'outShort')}{' '}
              <strong
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="inline-block font-mono-num text-[var(--text-primary)] font-semibold"
              >
                {fmt(filteredTotals.expense)}
              </strong>
            </span>
          </div>
        </div>
      </div>

      {/* Ledger Table */}
      <div className="surface-panel overflow-hidden">
        {paginated.length === 0 ? (
          <EmptyState
            icon={<Search className="w-4 h-4" />}
            title={
              transactions.length === 0
                ? t(lang, 'noTxYet')
                : t(lang, 'noMatchingTx')
            }
            description={
              transactions.length === 0
                ? t(lang, 'noTxYetDesc')
                : t(lang, 'noMatchingTxDesc')
            }
            actionLabel={
              transactions.length === 0
                ? t(lang, 'addTransaction')
                : t(lang, 'resetFilters')
            }
            onAction={transactions.length === 0 ? onOpenAdd : resetFilters}
          />
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-subtle)]">
                    <th className="py-3 px-5 text-start meta-label">{t(lang, 'colTransaction')}</th>
                    <th className="py-3 px-4 text-start meta-label">{t(lang, 'colCategory')}</th>
                    <th className="py-3 px-4 text-start meta-label">{t(lang, 'colDate')}</th>
                    <th className="py-3 px-4 text-end meta-label">{t(lang, 'colAmount')}</th>
                    <th className="py-3 px-5 text-end meta-label">{t(lang, 'colActions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] text-[13px]">
                  {paginated.map((tx) => {
                    const isIncome = tx.type === 'income';
                    return (
                      <tr
                        key={tx.id}
                        className="hover:bg-[var(--surface-hover)] transition-colors"
                      >
                        <td className="py-3 px-5 max-w-xs">
                          <div className="flex items-center gap-3 min-w-0">
                            <CategoryIcon
                              category={tx.category}
                              type={tx.type}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-[var(--text-primary)] truncate">
                                  {tx.title}
                                </span>
                                {tx.isDemo && settings.showDemoBadge && (
                                  <span className="text-[11px] text-[var(--text-muted)] shrink-0">
                                    {t(lang, 'sample')}
                                  </span>
                                )}
                              </div>
                              {tx.description && (
                                <p className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                                  {tx.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          <span>{translateCategory(tx.category, lang)}</span>
                          <span className="mx-1.5 text-[var(--text-muted)]" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={
                              isIncome
                                ? 'text-[var(--positive)] font-medium'
                                : 'text-[var(--text-muted)]'
                            }
                          >
                            {isIncome ? t(lang, 'filterIncome') : t(lang, 'filterExpense')}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-xs font-mono-num text-[var(--text-muted)] whitespace-nowrap">
                          {formatDisplayDate(tx.date, lang)}
                        </td>
                        <td
                          className={`py-3 px-4 text-end font-mono-num font-semibold whitespace-nowrap ${
                            isIncome
                              ? 'text-[var(--positive)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          <span
                            dir={lang === 'ar' ? 'rtl' : 'ltr'}
                            className="inline-block tabular-nums"
                          >
                            {fmt(isIncome ? tx.amount : -tx.amount, true)}
                          </span>
                        </td>
                        <td className="py-3 px-5 text-end whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => onEdit(tx)}
                              aria-label={`${t(lang, 'edit')} ${tx.title}`}
                              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-elevated)] transition-colors"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(tx)}
                              aria-label={`${t(lang, 'delete')} ${tx.title}`}
                              className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-elevated)] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile List */}
            <ul className="md:hidden divide-y divide-[var(--border)]">
              {paginated.map((tx) => {
                const isIncome = tx.type === 'income';
                return (
                  <li key={tx.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon
                          category={tx.category}
                          type={tx.type}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                            {tx.title}
                          </p>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                            {translateCategory(tx.category, lang)} ·{' '}
                            {formatShortDate(tx.date, lang)}
                          </p>
                        </div>
                      </div>
                      <span
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className={`text-sm font-mono-num font-semibold whitespace-nowrap shrink-0 tabular-nums ${
                          isIncome
                            ? 'text-[var(--positive)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {fmt(isIncome ? tx.amount : -tx.amount, true)}
                      </span>
                    </div>
                    {tx.description && (
                      <p className="text-xs text-[var(--text-muted)]">
                        {tx.description}
                      </p>
                    )}
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {tx.isDemo && settings.showDemoBadge
                          ? t(lang, 'sampleRecord')
                          : t(lang, 'personalEntry')}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onEdit(tx)}
                          aria-label={`${t(lang, 'edit')} ${tx.title}`}
                          className="btn-secondary min-h-[38px] py-1.5 px-3.5 text-xs"
                        >
                          {t(lang, 'edit')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(tx)}
                          aria-label={`${t(lang, 'delete')} ${tx.title}`}
                          className="btn-secondary min-h-[38px] py-1.5 px-3.5 text-xs text-[var(--danger)]"
                        >
                          {t(lang, 'delete')}
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            {/* Pagination Footer */}
            {totalPages > 1 && (
              <div className="px-5 py-3.5 border-t border-[var(--border)] flex items-center justify-between gap-4 bg-[var(--surface-subtle)]">
                <span className="text-xs text-[var(--text-muted)] font-mono-num">
                  {t(lang, 'pageOf')} {safePage} {t(lang, 'ofWord')} {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label={t(lang, 'prev')}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 rtl:rotate-180" />
                    <span>{t(lang, 'prev')}</span>
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label={t(lang, 'next')}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <span>{t(lang, 'next')}</span>
                    <ChevronRight className="w-3.5 h-3.5 rtl:rotate-180" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDelete(deleteTarget.id);
        }}
        title={t(lang, 'deleteTxTitle')}
        message={
          deleteTarget
            ? lang === 'fr'
              ? `Supprimer "${deleteTarget.title}" (${formatDZD(deleteTarget.amount, {
                  style: settings.currencyStyle,
                  lang,
                })}) ? Les soldes et graphiques seront recalculés.`
              : lang === 'ar'
                ? `حذف "${deleteTarget.title}" (${formatDZD(deleteTarget.amount, {
                    style: settings.currencyStyle,
                    lang,
                  })})؟ سيتم تحديث الأرصدة والميزانيات فوراً.`
                : `Remove "${deleteTarget.title}" (${formatDZD(deleteTarget.amount, {
                    style: settings.currencyStyle,
                    lang,
                  })})? All balances, charts, and budgets will recalculate immediately.`
            : ''
        }
        confirmLabel={t(lang, 'deleteTxBtn')}
        cancelLabel={t(lang, 'cancel')}
      />
    </div>
  );
}
