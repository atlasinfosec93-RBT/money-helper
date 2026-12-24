import React, { useMemo, useState } from 'react';
import { Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react';
import type { AppSettings, SavingsGoal } from '../../types/finance';
import { calculateGoalStatus } from '../../utils/calculations';
import {
  formatDZD,
  formatDisplayDate,
  parseDZDInput,
  toISODate,
} from '../../utils/formatters';
import { t } from '../../utils/i18n';
import { ConfirmDialog, EmptyState, Modal } from '../ui/Primitives';

interface GoalsViewProps {
  goals: SavingsGoal[];
  settings: AppSettings;
  onSaveGoal: (data: {
    id?: string;
    name: string;
    targetAmount: number;
    currentAmount: number;
    targetDate: string;
  }) => void;
  onContributeGoal: (goalId: string, amountToAdd: number) => void;
  onDeleteGoal: (id: string) => void;
}

export function GoalsView({
  goals,
  settings,
  onSaveGoal,
  onContributeGoal,
  onDeleteGoal,
}: GoalsViewProps) {
  const lang = settings.language;
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [contributeTarget, setContributeTarget] = useState<SavingsGoal | null>(
    null
  );
  const [deleteTarget, setDeleteTarget] = useState<SavingsGoal | null>(null);

  const [name, setName] = useState('');
  const [targetRaw, setTargetRaw] = useState('');
  const [currentRaw, setCurrentRaw] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [goalFormError, setGoalFormError] = useState('');

  const [contribRaw, setContribRaw] = useState('');
  const [contribError, setContribError] = useState('');

  const goalStatuses = useMemo(
    () => goals.map(calculateGoalStatus),
    [goals]
  );

  const summary = useMemo(() => {
    let totalSaved = 0;
    let totalTarget = 0;
    let completed = 0;
    for (const s of goalStatuses) {
      totalSaved += s.goal.currentAmount;
      totalTarget += s.goal.targetAmount;
      if (s.isCompleted) completed++;
    }
    const overallPct =
      totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;
    return { totalSaved, totalTarget, completed, overallPct };
  }, [goalStatuses]);

  const fmt = (val: number) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      lang,
    });

  const openCreateGoal = () => {
    setEditingGoal(null);
    setName('');
    setTargetRaw('');
    setCurrentRaw('0');
    const sixMonths = new Date();
    sixMonths.setMonth(sixMonths.getMonth() + 6);
    setTargetDate(toISODate(sixMonths));
    setGoalFormError('');
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: SavingsGoal) => {
    setEditingGoal(g);
    setName(g.name);
    setTargetRaw(String(Math.round(g.targetAmount)));
    setCurrentRaw(String(Math.round(g.currentAmount)));
    setTargetDate(g.targetDate);
    setGoalFormError('');
    setGoalModalOpen(true);
  };

  const openContribute = (g: SavingsGoal) => {
    setContributeTarget(g);
    setContribRaw('');
    setContribError('');
  };

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setGoalFormError(
        lang === 'fr'
          ? 'Entrez un nom pour cet objectif.'
          : lang === 'ar'
            ? 'أدخل اسماً للهدف.'
            : 'Enter a goal name.'
      );
      return;
    }
    const targetAmt = parseDZDInput(targetRaw);
    if (targetAmt === null) {
      setGoalFormError(
        lang === 'fr'
          ? 'Entrez un montant cible supérieur à 0 DZD.'
          : lang === 'ar'
            ? 'أدخل مبلغاً مستهدفاً أكبر من 0 دج.'
            : 'Enter a valid target amount greater than 0 DZD.'
      );
      return;
    }
    const cleanedCurrent = currentRaw.replace(/[\s,]/g, '').trim();
    let currentAmt = 0;
    if (cleanedCurrent !== '' && cleanedCurrent !== '0') {
      const parsedCur = parseDZDInput(cleanedCurrent);
      if (parsedCur === null) {
        setGoalFormError(
          lang === 'fr'
            ? 'Le montant épargné doit être 0 ou un entier positif en DZD.'
            : lang === 'ar'
              ? 'يجب أن يكون المبلغ المدخر 0 أو رقماً موجباً بالدينار.'
              : 'Current saved amount must be 0 or a whole positive DZD amount.'
        );
        return;
      }
      currentAmt = parsedCur;
    }
    if (!targetDate) {
      setGoalFormError(
        lang === 'fr'
          ? 'Sélectionnez une date cible.'
          : lang === 'ar'
            ? 'اختر تاريخاً مستهدفاً.'
            : 'Select a target date.'
      );
      return;
    }

    onSaveGoal({
      id: editingGoal?.id,
      name: trimmedName,
      targetAmount: targetAmt,
      currentAmount: currentAmt,
      targetDate,
    });
    setGoalModalOpen(false);
  };

  const handleContributeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributeTarget) return;
    const amountToAdd = parseDZDInput(contribRaw);
    if (amountToAdd === null) {
      setContribError(
        lang === 'fr'
          ? 'Entrez un montant entier supérieur à 0 DZD.'
          : lang === 'ar'
            ? 'أدخل مبلغاً صحيحاً أكبر من 0 دج.'
            : 'Enter a valid whole-number contribution greater than 0 DZD.'
      );
      return;
    }
    onContributeGoal(contributeTarget.id, amountToAdd);
    setContributeTarget(null);
  };

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h2 className="page-title">{t(lang, 'goalsTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
            {t(lang, 'goalsSubtitle')}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateGoal}
          className="btn-primary self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t(lang, 'newGoal')}</span>
        </button>
      </div>

      {/* Hairline-Divided Goals Summary Strip */}
      <section className="surface-panel overflow-hidden stagger-1">
        <div className="grid grid-cols-2 sm:grid-cols-3 border-[var(--border)]">
          <div className="col-span-2 sm:col-span-1 p-4 sm:p-5 border-b sm:border-b-0 sm:border-e border-[var(--border)]">
            <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'totalSavedGoals')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="mt-2 sm:mt-2.5 text-xl sm:text-2xl font-semibold font-mono-num text-[var(--positive)] tracking-tight rtl:text-start whitespace-nowrap"
            >
              {fmt(summary.totalSaved)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)]">
              {goals.length} {t(lang, 'activeGoalsWord')}
            </p>
          </div>

          <div className="p-4 sm:p-5 border-e border-[var(--border)]">
            <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'combinedTarget')}</span>
            <p
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="mt-2 sm:mt-2.5 text-base sm:text-2xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight rtl:text-start whitespace-nowrap"
            >
              {fmt(summary.totalTarget)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs font-mono-num text-[var(--text-muted)] whitespace-nowrap">
              <span className="hidden sm:inline">{t(lang, 'overallProgress')} </span>
              <span>{summary.overallPct}%</span>
            </p>
          </div>

          <div className="p-4 sm:p-5">
            <span className="meta-label text-[10px] sm:text-[11px]">{t(lang, 'completedGoals')}</span>
            <p
              dir="ltr"
              className="mt-2 sm:mt-2.5 text-base sm:text-2xl font-semibold font-mono-num text-[var(--text-primary)] tracking-tight rtl:text-end whitespace-nowrap"
            >
              {summary.completed} / {goals.length}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-[var(--text-muted)] truncate">
              {t(lang, 'milestonesReached')}
            </p>
          </div>
        </div>
      </section>

      {/* Goals Grid */}
      {goalStatuses.length === 0 ? (
        <div className="surface-panel">
          <EmptyState
            icon={<PiggyBank className="w-5 h-5" />}
            title={t(lang, 'noGoalsTitle')}
            description={t(lang, 'noGoalsDesc')}
            actionLabel={t(lang, 'createGoalBtn')}
            onAction={openCreateGoal}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 stagger-2">
          {goalStatuses.map((status) => {
            const { goal, percentage, remaining, isCompleted } = status;
            const ringRadius = 19;
            const ringCircumference = 2 * Math.PI * ringRadius;
            const ringOffset =
              ringCircumference - (percentage / 100) * ringCircumference;
            return (
              <div
                key={goal.id}
                className="surface-panel p-5 flex flex-col justify-between gap-5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="relative w-12 h-12 shrink-0 flex items-center justify-center"
                      aria-label={`${percentage}% ${t(lang, 'fundedWord')}`}
                    >
                      <svg className="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                        <circle
                          cx="24"
                          cy="24"
                          r={ringRadius}
                          fill="none"
                          stroke="var(--surface-elevated)"
                          strokeWidth="3.5"
                        />
                        <circle
                          cx="24"
                          cy="24"
                          r={ringRadius}
                          fill="none"
                          stroke="var(--accent)"
                          strokeWidth="3.5"
                          strokeLinecap="round"
                          strokeDasharray={ringCircumference}
                          strokeDashoffset={ringOffset}
                          className="transition-[stroke-dashoffset] duration-700 ease-[var(--ease-out-expo)]"
                        />
                      </svg>
                      <span className="absolute text-[10px] font-mono-num font-semibold text-[var(--text-primary)]">
                        {percentage}%
                      </span>
                    </div>

                    <div className="min-w-0">
                      <h3
                        className="text-[14px] font-semibold text-[var(--text-primary)] leading-snug line-clamp-2"
                        title={goal.name}
                      >
                        {goal.name}
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono-num">
                        {t(lang, 'targetDateLabel')}{' '}
                        {formatDisplayDate(goal.targetDate, lang)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditGoal(goal)}
                      aria-label={`${t(lang, 'edit')} ${goal.name}`}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(goal)}
                      aria-label={`${t(lang, 'delete')} ${goal.name}`}
                      className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      dir={lang === 'ar' ? 'rtl' : 'ltr'}
                      className="text-lg font-semibold font-mono-num text-[var(--text-primary)] tracking-tight"
                    >
                      {fmt(goal.currentAmount)}
                    </span>
                    <span className="text-xs font-mono-num text-[var(--text-muted)]">
                      {t(lang, 'ofTargetWord')}{' '}
                      <span dir={lang === 'ar' ? 'rtl' : 'ltr'} className="inline-block">
                        {fmt(goal.targetAmount)}
                      </span>
                    </span>
                  </div>

                  <div className="h-[3px] w-full rounded-full bg-[var(--surface-elevated)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[var(--accent)] to-[var(--accent-end)] animate-progress-fill transition-transform duration-500"
                      style={{ width: `${percentage}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <span
                      className={`font-mono-num font-medium ${
                        isCompleted ? 'text-[var(--positive)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {percentage}%{' '}
                      {isCompleted
                        ? `· ${t(lang, 'completedWord')}`
                        : t(lang, 'fundedWord')}
                    </span>
                    <span className="font-mono-num text-[var(--text-muted)]">
                      {isCompleted ? (
                        t(lang, 'goalReached')
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <span dir={lang === 'ar' ? 'rtl' : 'ltr'}>{fmt(remaining)}</span>
                          <span>{t(lang, 'leftWord')}</span>
                        </span>
                      )}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openContribute(goal)}
                  className="btn-secondary w-full py-2 text-xs"
                >
                  {t(lang, 'addFundsBtn')}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Goal Modal */}
      <Modal
        open={goalModalOpen}
        onClose={() => setGoalModalOpen(false)}
        title={
          editingGoal ? t(lang, 'editGoalTitle') : t(lang, 'createGoalTitle')
        }
        subtitle={t(lang, 'trackGoalSub')}
      >
        <form onSubmit={handleGoalSubmit} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="goal-name"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              {t(lang, 'goalName')}
            </label>
            <input
              id="goal-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setGoalFormError('');
              }}
              placeholder={t(lang, 'goalNamePlaceholder')}
              className="input-field"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="goal-target"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                {t(lang, 'targetAmountDzd')}
              </label>
              <input
                id="goal-target"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={targetRaw}
                onChange={(e) => {
                  setTargetRaw(e.target.value);
                  setGoalFormError('');
                }}
                placeholder="500000"
                className="input-field font-mono-num"
              />
            </div>

            <div>
              <label
                htmlFor="goal-current"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                {t(lang, 'currentSavedDzd')}
              </label>
              <input
                id="goal-current"
                type="text"
                inputMode="numeric"
                dir="ltr"
                value={currentRaw}
                onChange={(e) => {
                  setCurrentRaw(e.target.value);
                  setGoalFormError('');
                }}
                placeholder="0"
                className="input-field font-mono-num"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="goal-date"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              {t(lang, 'targetDate')}
            </label>
            <input
              id="goal-date"
              type="date"
              dir="ltr"
              value={targetDate}
              onChange={(e) => {
                setTargetDate(e.target.value);
                setGoalFormError('');
              }}
              className="input-field font-mono-num"
            />
          </div>

          {goalFormError && <p className="text-xs text-[var(--danger)]">{goalFormError}</p>}

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[var(--border)]">
            <button type="button" onClick={() => setGoalModalOpen(false)} className="btn-secondary">
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {editingGoal ? t(lang, 'saveGoal') : t(lang, 'createGoalBtn')}
            </button>
          </div>
        </form>
      </Modal>

      {/* Contribute Funds Modal */}
      <Modal
        open={Boolean(contributeTarget)}
        onClose={() => setContributeTarget(null)}
        title={t(lang, 'addFundsBtn')}
        subtitle={
          contributeTarget
            ? `${t(lang, 'contributingTo')} "${contributeTarget.name}"`
            : undefined
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleContributeSubmit} className="space-y-4" noValidate>
          {contributeTarget && (
            <p className="text-xs text-[var(--text-muted)] font-mono-num">
              {t(lang, 'currentBalanceLabel')}{' '}
              <span dir={lang === 'ar' ? 'rtl' : 'ltr'} className="inline-block text-[var(--text-primary)]">
                {fmt(contributeTarget.currentAmount)} / {fmt(contributeTarget.targetAmount)}
              </span>
            </p>
          )}
          <div>
            <label
              htmlFor="contrib-amount"
              className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              {t(lang, 'howMuchAdd')}
            </label>
            <input
              id="contrib-amount"
              type="text"
              inputMode="numeric"
              dir="ltr"
              value={contribRaw}
              onChange={(e) => {
                setContribRaw(e.target.value);
                setContribError('');
              }}
              placeholder="15000"
              className="input-field font-mono-num"
            />
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {[2000, 5000, 10000, 25000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  dir="ltr"
                  onClick={() => {
                    setContribRaw(String(amt));
                    setContribError('');
                  }}
                  className="px-2.5 py-1 text-[11px] font-mono-num font-medium rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                >
                  +{amt.toLocaleString('en-US')}
                </button>
              ))}
              {contributeTarget &&
                contributeTarget.targetAmount > contributeTarget.currentAmount && (
                  <button
                    type="button"
                    onClick={() => {
                      setContribRaw(
                        String(
                          contributeTarget.targetAmount -
                            contributeTarget.currentAmount
                        )
                      );
                      setContribError('');
                    }}
                    className="px-2.5 py-1 text-[11px] font-medium rounded-[var(--radius-sm)] border border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] transition-colors"
                  >
                    {t(lang, 'completeGoalBtn')}
                  </button>
                )}
            </div>
            {contribError && <p className="mt-1.5 text-xs text-[var(--danger)]">{contribError}</p>}
          </div>

          <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-[var(--border)]">
            <button type="button" onClick={() => setContributeTarget(null)} className="btn-secondary">
              {t(lang, 'cancel')}
            </button>
            <button type="submit" className="btn-primary">
              {t(lang, 'addMoneyBtn')}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) onDeleteGoal(deleteTarget.id);
        }}
        title={t(lang, 'deleteGoalTitle')}
        message={
          deleteTarget
            ? lang === 'fr'
              ? `Supprimer « ${deleteTarget.name} » ? Cela retirera cet objectif de votre suivi.`
              : lang === 'ar'
                ? `حذف هدف "${deleteTarget.name}"؟ سيتم إزالته من قائمة أهداف الادخار.`
                : `Delete "${deleteTarget.name}"? This removes the goal tracker from your savings overview.`
            : ''
        }
        confirmLabel={t(lang, 'deleteGoalBtn')}
        cancelLabel={t(lang, 'cancel')}
      />
    </div>
  );
}
