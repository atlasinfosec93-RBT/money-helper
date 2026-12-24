import React, { useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  HandCoins,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { CategoryIcon } from '../ui/CategoryIcon';
import {
  EXPENSE_CATEGORIES,
  type AppSettings,
  type BillCadence,
  type RecurringBill,
  type SlefDirection,
  type SlefRecord,
  type Transaction,
} from '../../types/finance';
import {
  calculateMonthlyBillCommitment,
  calculateSlefSummary,
  getBillCountdown,
} from '../../utils/billsAndSlef';
import {
  formatDisplayDate,
  formatDZD,
  getCurrencyUnit,
  parseDZDInput,
  toISODate,
} from '../../utils/formatters';
import { formatDaysCount, t, translateCategory } from '../../utils/i18n';
import { ConfirmDialog, EmptyState, Modal } from '../ui/Primitives';

interface ObligationsViewProps {
  bills: RecurringBill[];
  slef: SlefRecord[];
  ledgerBalance: number;
  settings: AppSettings;
  onSaveBill: (bill: Omit<RecurringBill, 'id' | 'status'> & { id?: string }) => void;
  onMarkBillPaid: (bill: RecurringBill) => void;
  onDeleteBill: (id: string) => void;
  onSaveSlef: (
    item: Omit<SlefRecord, 'id' | 'status' | 'paidAmount'> & {
      id?: string;
      paidAmount?: number;
      alsoLogTx?: boolean;
    }
  ) => void;
  onRepaySlef: (
    record: SlefRecord,
    amount: number,
    alsoLogTx: boolean
  ) => void;
  onDeleteSlef: (id: string) => void;
  onAddQuickTransaction?: (tx: Omit<Transaction, 'id' | 'createdAt'>) => void;
}

export function ObligationsView({
  bills,
  slef,
  ledgerBalance,
  settings,
  onSaveBill,
  onMarkBillPaid,
  onDeleteBill,
  onSaveSlef,
  onRepaySlef,
  onDeleteSlef,
}: ObligationsViewProps) {
  const lang = settings.language;
  const currencyUnit = getCurrencyUnit(lang);
  const todayIso = useMemo(() => toISODate(new Date()), []);
  const now = useMemo(() => new Date(), []);

  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<RecurringBill | null>(null);
  const [billName, setBillName] = useState('');
  const [billAmountRaw, setBillAmountRaw] = useState('');
  const [billCategory, setBillCategory] = useState<string>('Utilities & Telecom');
  const [billDueDate, setBillDueDate] = useState(todayIso);
  const [billCadence, setBillCadence] = useState<BillCadence>('monthly');
  const [billTotalInstRaw, setBillTotalInstRaw] = useState('0');
  const [billRemInstRaw, setBillRemInstRaw] = useState('0');
  const [billNotes, setBillNotes] = useState('');
  const [billError, setBillError] = useState('');

  const [slefModalOpen, setSlefModalOpen] = useState(false);
  const [editingSlef, setEditingSlef] = useState<SlefRecord | null>(null);
  const [slefPerson, setSlefPerson] = useState('');
  const [slefDirection, setSlefDirection] = useState<SlefDirection>('lent');
  const [slefAmountRaw, setSlefAmountRaw] = useState('');
  const [slefDate, setSlefDate] = useState(todayIso);
  const [slefNote, setSlefNote] = useState('');
  const [slefAlsoLogTx, setSlefAlsoLogTx] = useState(false);
  const [slefError, setSlefError] = useState('');

  const [repayingRecord, setRepayingRecord] = useState<SlefRecord | null>(null);
  const [repayAmountRaw, setRepayAmountRaw] = useState('');
  const [repayAlsoLogTx, setRepayAlsoLogTx] = useState(true);
  const [repayError, setRepayError] = useState('');

  const [slefFilter, setSlefFilter] = useState<'all' | 'open' | 'settled'>('all');
  const [deletingBillId, setDeletingBillId] = useState<string | null>(null);
  const [deletingSlefId, setDeletingSlefId] = useState<string | null>(null);

  const fmt = (val: number, opts?: { signed?: boolean }) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      signed: opts?.signed,
      lang,
    });

  const slefSummary = useMemo(
    () => calculateSlefSummary(slef, ledgerBalance),
    [slef, ledgerBalance]
  );

  const monthlyCommitment = useMemo(
    () => calculateMonthlyBillCommitment(bills),
    [bills]
  );

  const sortedBills = useMemo(() => {
    return [...bills].sort((a, b) => {
      if (a.status !== b.status) return a.status === 'active' ? -1 : 1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [bills]);

  const filteredSlef = useMemo(() => {
    return [...slef]
      .filter((r) => {
        if (slefFilter === 'open') return r.status === 'open';
        if (slefFilter === 'settled') return r.status === 'settled';
        return true;
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'open' ? -1 : 1;
        return b.date.localeCompare(a.date);
      });
  }, [slef, slefFilter]);

  const openAddBill = () => {
    setEditingBill(null);
    setBillName('');
    setBillAmountRaw('');
    setBillCategory('Utilities & Telecom');
    setBillDueDate(todayIso);
    setBillCadence('monthly');
    setBillTotalInstRaw('0');
    setBillRemInstRaw('0');
    setBillNotes('');
    setBillError('');
    setBillModalOpen(true);
  };

  const openEditBill = (bill: RecurringBill) => {
    setEditingBill(bill);
    setBillName(bill.name);
    setBillAmountRaw(String(Math.round(bill.amount)));
    setBillCategory(bill.category);
    setBillDueDate(bill.dueDate);
    setBillCadence(bill.cadence);
    setBillTotalInstRaw(String(bill.totalInstallments));
    setBillRemInstRaw(String(bill.remainingInstallments));
    setBillNotes(bill.notes ?? '');
    setBillError('');
    setBillModalOpen(true);
  };

  const handleBillSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = billName.trim();
    const amount = parseDZDInput(billAmountRaw);
    if (!trimmed) {
      setBillError(t(lang, 'txFormErrTitle'));
      return;
    }
    if (amount === null) {
      setBillError(t(lang, 'txFormErrAmount'));
      return;
    }
    const totalInst = Math.max(0, Math.min(360, Number.parseInt(billTotalInstRaw || '0', 10) || 0));
    const remRaw = Number.parseInt(billRemInstRaw || String(totalInst), 10);
    const remInst =
      totalInst === 0
        ? 0
        : Math.max(1, Math.min(totalInst, Number.isFinite(remRaw) ? remRaw : totalInst));

    onSaveBill({
      id: editingBill?.id,
      name: trimmed.slice(0, 120),
      amount,
      category: billCategory,
      dueDate: billDueDate || todayIso,
      cadence: billCadence,
      totalInstallments: totalInst,
      remainingInstallments: remInst,
      lastPaidDate: editingBill?.lastPaidDate,
      notes: billNotes.trim() || undefined,
    });
    setBillModalOpen(false);
  };

  const openAddSlef = () => {
    setEditingSlef(null);
    setSlefPerson('');
    setSlefDirection('lent');
    setSlefAmountRaw('');
    setSlefDate(todayIso);
    setSlefNote('');
    setSlefAlsoLogTx(false);
    setSlefError('');
    setSlefModalOpen(true);
  };

  const openEditSlef = (rec: SlefRecord) => {
    setEditingSlef(rec);
    setSlefPerson(rec.person);
    setSlefDirection(rec.direction);
    setSlefAmountRaw(String(Math.round(rec.amount)));
    setSlefDate(rec.date);
    setSlefNote(rec.note ?? '');
    setSlefAlsoLogTx(false);
    setSlefError('');
    setSlefModalOpen(true);
  };

  const handleSlefSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const person = slefPerson.trim();
    const amount = parseDZDInput(slefAmountRaw);
    if (!person) {
      setSlefError(t(lang, 'txFormErrTitle'));
      return;
    }
    if (amount === null) {
      setSlefError(t(lang, 'txFormErrAmount'));
      return;
    }

    onSaveSlef({
      id: editingSlef?.id,
      person: person.slice(0, 100),
      direction: slefDirection,
      amount,
      paidAmount: editingSlef?.paidAmount ?? 0,
      date: slefDate || todayIso,
      note: slefNote.trim() || undefined,
      alsoLogTx: !editingSlef && slefAlsoLogTx,
    });
    setSlefModalOpen(false);
  };

  const openRepayModal = (rec: SlefRecord) => {
    const remaining = Math.max(0, rec.amount - rec.paidAmount);
    setRepayingRecord(rec);
    setRepayAmountRaw(String(remaining));
    setRepayAlsoLogTx(true);
    setRepayError('');
  };

  const handleRepaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!repayingRecord) return;
    const amt = parseDZDInput(repayAmountRaw);
    if (amt === null) {
      setRepayError(t(lang, 'txFormErrAmount'));
      return;
    }
    onRepaySlef(repayingRecord, amt, repayAlsoLogTx);
    setRepayingRecord(null);
  };

  const cadenceLabel = (cadence: BillCadence): string => {
    if (cadence === 'bimonthly') return t(lang, 'cadenceBimonthly');
    if (cadence === 'quarterly') return t(lang, 'cadenceQuarterly');
    if (cadence === 'once') return t(lang, 'cadenceOnce');
    return t(lang, 'cadenceMonthly');
  };

  const countdownStatus = (bill: RecurringBill): { text: string; toneClass: string } => {
    const info = getBillCountdown(bill, now);
    if (info.urgency === 'completed') {
      return {
        text: t(lang, 'completedBillLabel'),
        toneClass: 'text-[var(--positive)]',
      };
    }
    if (info.urgency === 'overdue') {
      return {
        text: `${t(lang, 'overdueByDays')} ${formatDaysCount(Math.abs(info.daysDelta), lang)}`,
        toneClass: 'text-[var(--danger)]',
      };
    }
    if (info.daysDelta === 0) {
      return {
        text: t(lang, 'dueToday'),
        toneClass: 'text-[var(--warning)]',
      };
    }
    return {
      text: `${t(lang, 'dueInDays')} ${formatDaysCount(info.daysDelta, lang)}`,
      toneClass:
        info.urgency === 'due_soon'
          ? 'text-[var(--warning)]'
          : 'text-[var(--text-muted)]',
    };
  };

  return (
    <div className="space-y-10">
      {/* SECTION 1: RECURRING BILLS & INSTALLMENT COUNTDOWN */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
          <div className="space-y-1">
            <h2 className="page-title">{t(lang, 'billsTitle')}</h2>
            <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
              {t(lang, 'billsSub')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 self-start sm:self-auto">
            <div className="text-xs">
              <span className="text-[var(--text-muted)] me-2">
                {t(lang, 'monthlyCommitmentTotal')}:
              </span>
              <bdi
                dir={lang === 'ar' ? 'rtl' : 'ltr'}
                className="font-mono-num font-semibold text-[var(--text-primary)]"
              >
                {fmt(monthlyCommitment)}
              </bdi>
            </div>
            <button type="button" onClick={openAddBill} className="btn-primary">
              <Plus className="w-4 h-4" />
              <span>{t(lang, 'addBillBtn')}</span>
            </button>
          </div>
        </div>

        {sortedBills.length === 0 ? (
          <div className="surface-panel">
            <EmptyState
              icon={<CalendarClock className="w-5 h-5" />}
              title={t(lang, 'noBillsTitle')}
              description={t(lang, 'noBillsDesc')}
              actionLabel={t(lang, 'addBillBtn')}
              onAction={openAddBill}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {sortedBills.map((bill) => {
              const status = countdownStatus(bill);
              const isCompleted = bill.status === 'completed';
              const hasInstallments = bill.totalInstallments > 0;
              const paidCount = hasInstallments
                ? Math.max(0, bill.totalInstallments - bill.remainingInstallments)
                : 0;
              const instProgress = hasInstallments
                ? Math.min(100, Math.round((paidCount / bill.totalInstallments) * 100))
                : 0;

              return (
                <article
                  key={bill.id}
                  className={`surface-panel p-5 flex flex-col justify-between gap-5 transition-colors ${
                    isCompleted ? 'bg-[var(--surface-subtle)] opacity-75' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CategoryIcon
                          category={bill.category}
                          type="expense"
                          size="sm"
                        />
                        <div className="min-w-0">
                          <h3 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                            {bill.name}
                          </h3>
                          <p className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                            {translateCategory(bill.category, lang)} · {cadenceLabel(bill.cadence)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${status.toneClass}`}
                      >
                        {status.text}
                      </span>
                    </div>

                    <div className="mt-5 flex items-baseline justify-between gap-2">
                      <bdi
                        dir={lang === 'ar' ? 'rtl' : 'ltr'}
                        className="text-xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight"
                      >
                        {fmt(bill.amount)}
                      </bdi>
                      <span className="text-xs text-[var(--text-muted)] font-mono-num">
                        {formatDisplayDate(bill.dueDate, lang)}
                      </span>
                    </div>

                    {hasInstallments ? (
                      <div className="mt-4 space-y-2">
                        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                          <span className="font-mono-num">
                            <bdi dir="ltr">
                              {bill.remainingInstallments} / {bill.totalInstallments}
                            </bdi>{' '}
                            {t(lang, 'installmentsProgress')}
                          </span>
                          <bdi dir="ltr" className="font-mono-num">
                            {instProgress}%
                          </bdi>
                        </div>
                        <div className="h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-end)] animate-progress-fill transition-transform duration-500"
                            style={{ width: `${instProgress}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="mt-4 space-y-2">
                        <p className="text-xs text-[var(--text-muted)]">
                          {t(lang, 'continuousBill')}
                        </p>
                        <div className="h-[3px] w-full rounded-full bg-[var(--surface-elevated)]/60 overflow-hidden" />
                      </div>
                    )}

                    {bill.lastPaidDate && (
                      <p className="mt-2.5 text-[11px] text-[var(--text-muted)] font-mono-num">
                        {t(lang, 'paidOn')} {formatDisplayDate(bill.lastPaidDate, lang)}
                      </p>
                    )}
                  </div>

                  <div className="pt-3.5 border-t border-[var(--border)] flex items-center justify-between gap-2">
                    {!isCompleted ? (
                      <button
                        type="button"
                        onClick={() => onMarkBillPaid(bill)}
                        className="flex-1 btn-primary py-2 text-xs"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t(lang, 'markAsPaid')}</span>
                      </button>
                    ) : (
                      <span className="flex-1 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--positive)]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t(lang, 'completedBillLabel')}
                      </span>
                    )}

                    <div className="flex items-center gap-0.5 shrink-0">
                      {!isCompleted && (
                        <button
                          type="button"
                          onClick={() => openEditBill(bill)}
                          aria-label={t(lang, 'edit')}
                          className="p-2 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeletingBillId(bill.id)}
                        aria-label={t(lang, 'delete')}
                        className="p-2 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-hover)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* SECTION 2: LENT & BORROWED TRACKER (SLEF) */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
          <div className="space-y-1">
            <h2 className="page-title">{t(lang, 'slefTitle')}</h2>
            <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
              {t(lang, 'slefSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={openAddSlef}
            className="btn-secondary self-start sm:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>{t(lang, 'addSlefBtn')}</span>
          </button>
        </div>

        {/* Hairline-Divided Slef Balance Reconciliation Strip */}
        <div className="surface-panel overflow-hidden">
          <div className="grid grid-cols-2 lg:grid-cols-4 border-[var(--border)]">
            <div className="p-4 sm:p-5 border-b lg:border-b-0 border-e border-[var(--border)]">
              <p className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'ledgerBalanceWord')}</p>
              <p className="mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight whitespace-nowrap">
                <bdi dir={lang === 'ar' ? 'rtl' : 'ltr'}>{fmt(ledgerBalance)}</bdi>
              </p>
            </div>
            <div className="p-4 sm:p-5 border-b lg:border-b-0 lg:border-e border-[var(--border)]">
              <p className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'totalOwedToYou')}</p>
              <p className="mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num text-[var(--positive)] tracking-tight whitespace-nowrap">
                <bdi dir={lang === 'ar' ? 'rtl' : 'ltr'}>{fmt(slefSummary.totalLentOpen)}</bdi>
              </p>
            </div>
            <div className="p-4 sm:p-5 border-e border-[var(--border)]">
              <p className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'totalYouOwe')}</p>
              <p className="mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num text-[var(--warning)] tracking-tight whitespace-nowrap">
                <bdi dir={lang === 'ar' ? 'rtl' : 'ltr'}>{fmt(slefSummary.totalBorrowedOpen)}</bdi>
              </p>
            </div>
            <div className="p-4 sm:p-5 bg-[var(--accent-soft)]">
              <p className="meta-label text-[10px] sm:text-[11px] text-[var(--accent)]">
                {t(lang, 'realAvailableBalance')}
              </p>
              <p className="mt-2 sm:mt-2.5 text-base sm:text-xl font-semibold font-mono-num text-[var(--accent)] tracking-tight whitespace-nowrap">
                <bdi dir={lang === 'ar' ? 'rtl' : 'ltr'}>{fmt(slefSummary.realAvailableBalance)}</bdi>
              </p>
              <p className="mt-1 text-[10px] sm:text-[11px] text-[var(--text-secondary)]">
                {t(lang, 'afterSlefObligations')}
              </p>
            </div>
          </div>
        </div>

        {/* Slef Filter Bar */}
        <div className="segmented-track" role="group" aria-label="Filter Slef records">
          {(
            [
              { key: 'all', label: t(lang, 'filterAll') },
              { key: 'open', label: t(lang, 'slefOpen') },
              { key: 'settled', label: t(lang, 'slefSettled') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setSlefFilter(tab.key)}
              className={`segmented-btn ${
                slefFilter === tab.key ? 'segmented-btn-active' : ''
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {filteredSlef.length === 0 ? (
          <div className="surface-panel">
            <EmptyState
              icon={<HandCoins className="w-5 h-5" />}
              title={t(lang, 'noSlefTitle')}
              description={t(lang, 'noSlefDesc')}
              actionLabel={t(lang, 'addSlefBtn')}
              onAction={openAddSlef}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {filteredSlef.map((rec) => {
              const remaining = Math.max(0, rec.amount - rec.paidAmount);
              const isSettled = rec.status === 'settled';
              const isLent = rec.direction === 'lent';
              const pct =
                rec.amount > 0 ? Math.min(100, Math.round((rec.paidAmount / rec.amount) * 100)) : 0;

              return (
                <article
                  key={rec.id}
                  className={`surface-panel p-5 flex flex-col justify-between gap-5 ${
                    isSettled ? 'bg-[var(--surface-subtle)] opacity-75' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                          {rec.person}
                        </h3>
                        <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono-num">
                          {formatDisplayDate(rec.date, lang)}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          isSettled
                            ? 'text-[var(--text-muted)]'
                            : isLent
                              ? 'text-[var(--positive)]'
                              : 'text-[var(--warning)]'
                        }`}
                      >
                        {isSettled
                          ? t(lang, 'slefSettled')
                          : isLent
                            ? t(lang, 'slefLent')
                            : t(lang, 'slefBorrowed')}
                      </span>
                    </div>

                    <div className="mt-5 flex items-baseline justify-between gap-2">
                      <div>
                        <span className="text-[11px] text-[var(--text-muted)] block">
                          {t(lang, 'slefRemaining')}
                        </span>
                        <bdi
                          dir={lang === 'ar' ? 'rtl' : 'ltr'}
                          className="text-xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight"
                        >
                          {fmt(remaining)}
                        </bdi>
                      </div>
                      <div className="text-end">
                        <span className="text-[11px] text-[var(--text-muted)] block">
                          {t(lang, 'slefPaidSoFar')}
                        </span>
                        <bdi
                          dir={lang === 'ar' ? 'rtl' : 'ltr'}
                          className="text-xs font-mono-num text-[var(--text-secondary)]"
                        >
                          {fmt(rec.paidAmount)} / {fmt(rec.amount)}
                        </bdi>
                      </div>
                    </div>

                    <div className="mt-4 h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                      <div
                        className={`h-full rounded-full animate-progress-fill transition-transform duration-500 ${
                          isLent
                            ? 'bg-gradient-to-r from-[var(--positive)] to-[var(--accent-end)]'
                            : 'bg-[var(--warning)]'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {rec.note && (
                      <p className="mt-3 text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
                        {rec.note}
                      </p>
                    )}
                  </div>

                  <div className="pt-3.5 border-t border-[var(--border)] flex items-center justify-between gap-2">
                    {!isSettled ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openRepayModal(rec)}
                          className="flex-1 btn-secondary py-2 px-3 text-xs"
                        >
                          {t(lang, 'recordRepayment')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRepaySlef(rec, remaining, true)}
                          className="flex-1 btn-primary py-2 px-3 text-xs"
                        >
                          {t(lang, 'markSettled')}
                        </button>
                      </>
                    ) : (
                      <span className="flex-1 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--positive)]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {t(lang, 'slefSettled')}
                      </span>
                    )}

                    <div className="flex items-center gap-0.5 shrink-0">
                      {!isSettled && (
                        <button
                          type="button"
                          onClick={() => openEditSlef(rec)}
                          aria-label={t(lang, 'edit')}
                          className="p-2 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeletingSlefId(rec.id)}
                        aria-label={t(lang, 'delete')}
                        className="p-2 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-hover)] transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ADD / EDIT BILL MODAL */}
      <Modal
        open={billModalOpen}
        onClose={() => setBillModalOpen(false)}
        title={editingBill ? t(lang, 'editBillTitle') : t(lang, 'addBillBtn')}
        subtitle={t(lang, 'billsSub')}
      >
        <form onSubmit={handleBillSubmit} className="space-y-4" noValidate>
          {billError && <p className="text-xs text-[var(--danger)]">{billError}</p>}

          <div>
            <label htmlFor="bill-name" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t(lang, 'billName')}
            </label>
            <input
              id="bill-name"
              type="text"
              value={billName}
              onChange={(e) => setBillName(e.target.value)}
              placeholder={t(lang, 'billNamePlaceholder')}
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bill-amount" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'amountDzd')}
              </label>
              <div className="relative" dir="ltr">
                <input
                  id="bill-amount"
                  type="text"
                  inputMode="numeric"
                  value={billAmountRaw}
                  onChange={(e) => setBillAmountRaw(e.target.value)}
                  placeholder="4500"
                  className="input-field pr-14 pl-3.5 font-mono-num"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[var(--text-muted)] pointer-events-none">
                  {currencyUnit}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="bill-due" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'billDueDate')}
              </label>
              <input
                id="bill-due"
                type="date"
                dir="ltr"
                value={billDueDate}
                onChange={(e) => setBillDueDate(e.target.value)}
                className="input-field font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bill-cat" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'categoryLabel')}
              </label>
              <select
                id="bill-cat"
                value={billCategory}
                onChange={(e) => setBillCategory(e.target.value)}
                className="input-field"
              >
                {EXPENSE_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="bill-cadence" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'billCadence')}
              </label>
              <select
                id="bill-cadence"
                value={billCadence}
                onChange={(e) => setBillCadence(e.target.value as BillCadence)}
                className="input-field"
              >
                <option value="monthly">{t(lang, 'cadenceMonthly')}</option>
                <option value="bimonthly">{t(lang, 'cadenceBimonthly')}</option>
                <option value="quarterly">{t(lang, 'cadenceQuarterly')}</option>
                <option value="once">{t(lang, 'cadenceOnce')}</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="bill-total-inst" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'totalInstallmentsLabel')}
              </label>
              <input
                id="bill-total-inst"
                type="number"
                min={0}
                max={360}
                dir="ltr"
                value={billTotalInstRaw}
                onChange={(e) => {
                  setBillTotalInstRaw(e.target.value);
                  if (!editingBill) setBillRemInstRaw(e.target.value);
                }}
                className="input-field font-mono-num"
              />
            </div>

            <div>
              <label htmlFor="bill-rem-inst" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'remainingInstallmentsLabel')}
              </label>
              <input
                id="bill-rem-inst"
                type="number"
                min={0}
                max={360}
                dir="ltr"
                disabled={Number.parseInt(billTotalInstRaw || '0', 10) === 0}
                value={Number.parseInt(billTotalInstRaw || '0', 10) === 0 ? '0' : billRemInstRaw}
                onChange={(e) => setBillRemInstRaw(e.target.value)}
                className="input-field font-mono-num disabled:opacity-50"
              />
            </div>
          </div>

          <div>
            <label htmlFor="bill-notes" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t(lang, 'notesOptional')}
            </label>
            <input
              id="bill-notes"
              type="text"
              value={billNotes}
              onChange={(e) => setBillNotes(e.target.value)}
              placeholder={t(lang, 'notesPlaceholder')}
              className="input-field"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[var(--border)]">
            <button type="button" onClick={() => setBillModalOpen(false)} className="btn-secondary">
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {editingBill ? t(lang, 'saveChanges') : t(lang, 'addBillBtn')}
            </button>
          </div>
        </form>
      </Modal>

      {/* ADD / EDIT SLEF MODAL */}
      <Modal
        open={slefModalOpen}
        onClose={() => setSlefModalOpen(false)}
        title={editingSlef ? t(lang, 'editSlefTitle') : t(lang, 'addSlefBtn')}
        subtitle={t(lang, 'slefSub')}
      >
        <form onSubmit={handleSlefSubmit} className="space-y-4" noValidate>
          {slefError && <p className="text-xs text-[var(--danger)]">{slefError}</p>}

          <div className="segmented-track w-full grid grid-cols-2">
            <button
              type="button"
              onClick={() => setSlefDirection('lent')}
              className={`segmented-btn py-2 ${
                slefDirection === 'lent'
                  ? 'segmented-btn-active text-[var(--positive)]'
                  : ''
              }`}
            >
              {t(lang, 'slefLent')}
            </button>
            <button
              type="button"
              onClick={() => setSlefDirection('borrowed')}
              className={`segmented-btn py-2 ${
                slefDirection === 'borrowed'
                  ? 'segmented-btn-active text-[var(--warning)]'
                  : ''
              }`}
            >
              {t(lang, 'slefBorrowed')}
            </button>
          </div>

          <div>
            <label htmlFor="slef-person" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t(lang, 'slefPerson')}
            </label>
            <input
              id="slef-person"
              type="text"
              value={slefPerson}
              onChange={(e) => setSlefPerson(e.target.value)}
              placeholder={t(lang, 'slefPersonPlaceholder')}
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="slef-amount" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'slefAmount')}
              </label>
              <div className="relative" dir="ltr">
                <input
                  id="slef-amount"
                  type="text"
                  inputMode="numeric"
                  value={slefAmountRaw}
                  onChange={(e) => setSlefAmountRaw(e.target.value)}
                  placeholder="5000"
                  className="input-field pr-14 pl-3.5 font-mono-num"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[var(--text-muted)] pointer-events-none">
                  {currencyUnit}
                </span>
              </div>
            </div>

            <div>
              <label htmlFor="slef-date" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                {t(lang, 'dateLabel')}
              </label>
              <input
                id="slef-date"
                type="date"
                dir="ltr"
                value={slefDate}
                onChange={(e) => setSlefDate(e.target.value)}
                className="input-field font-mono-num"
              />
            </div>
          </div>

          <div>
            <label htmlFor="slef-note" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t(lang, 'notesOptional')}
            </label>
            <input
              id="slef-note"
              type="text"
              value={slefNote}
              onChange={(e) => setSlefNote(e.target.value)}
              placeholder={t(lang, 'notesPlaceholder')}
              className="input-field"
            />
          </div>

          {!editingSlef && (
            <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={slefAlsoLogTx}
                onChange={(e) => setSlefAlsoLogTx(e.target.checked)}
                className="w-4 h-4 rounded accent-[var(--accent)]"
              />
              <span>{t(lang, 'alsoLogTransaction')}</span>
            </label>
          )}

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[var(--border)]">
            <button type="button" onClick={() => setSlefModalOpen(false)} className="btn-secondary">
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {editingSlef ? t(lang, 'saveChanges') : t(lang, 'addSlefBtn')}
            </button>
          </div>
        </form>
      </Modal>

      {/* PARTIAL REPAYMENT MODAL */}
      <Modal
        open={Boolean(repayingRecord)}
        onClose={() => setRepayingRecord(null)}
        title={t(lang, 'recordRepayment')}
        subtitle={repayingRecord ? `${repayingRecord.person}` : ''}
      >
        <form onSubmit={handleRepaySubmit} className="space-y-4" noValidate>
          {repayError && <p className="text-xs text-[var(--danger)]">{repayError}</p>}
          <div>
            <label htmlFor="repay-amount" className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
              {t(lang, 'repayAmountPrompt')}
            </label>
            <div className="relative" dir="ltr">
              <input
                id="repay-amount"
                type="text"
                inputMode="numeric"
                value={repayAmountRaw}
                onChange={(e) => setRepayAmountRaw(e.target.value)}
                className="input-field pr-14 pl-3.5 font-mono-num"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono-num text-[var(--text-muted)] pointer-events-none">
                {currencyUnit}
              </span>
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer">
            <input
              type="checkbox"
              checked={repayAlsoLogTx}
              onChange={(e) => setRepayAlsoLogTx(e.target.checked)}
              className="w-4 h-4 rounded accent-[var(--accent)]"
            />
            <span>{t(lang, 'alsoLogTransaction')}</span>
          </label>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[var(--border)]">
            <button type="button" onClick={() => setRepayingRecord(null)} className="btn-secondary">
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {t(lang, 'confirmRepayment')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingBillId)}
        onClose={() => setDeletingBillId(null)}
        onConfirm={() => {
          if (deletingBillId) onDeleteBill(deletingBillId);
          setDeletingBillId(null);
        }}
        title={t(lang, 'delete')}
        message={t(lang, 'billsSub')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        destructive={true}
      />

      <ConfirmDialog
        open={Boolean(deletingSlefId)}
        onClose={() => setDeletingSlefId(null)}
        onConfirm={() => {
          if (deletingSlefId) onDeleteSlef(deletingSlefId);
          setDeletingSlefId(null);
        }}
        title={t(lang, 'delete')}
        message={t(lang, 'slefSub')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        destructive={true}
      />
    </div>
  );
}
