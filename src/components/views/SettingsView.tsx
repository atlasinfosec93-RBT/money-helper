import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Cloud,
  CloudOff,
  Download,
  LogIn,
  LogOut,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  AppSettings,
  Budget,
  SavingsGoal,
  Transaction,
} from '../../types/finance';
import {
  formatDZD,
  getCurrencyUnit,
  toISODate,
  transactionsToCsv,
} from '../../utils/formatters';
import { t } from '../../utils/i18n';
import { ConfirmDialog } from '../ui/Primitives';

interface SettingsViewProps {
  settings: AppSettings;
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  billsCount?: number;
  slefCount?: number;
  cloudUser?: User | null;
  syncStatus?: 'local' | 'syncing' | 'synced' | 'error';
  syncError?: string | null;
  onSignInGoogle?: () => void;
  onSignOut?: () => void;
  onSyncNow?: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onResetDemoData: () => void;
  onClearAllData: () => void;
  onNotify: (title: string, description?: string) => void;
}

export function SettingsView({
  settings,
  transactions,
  budgets,
  goals,
  billsCount = 0,
  slefCount = 0,
  cloudUser = null,
  syncStatus = 'local',
  syncError = null,
  onSignInGoogle,
  onSignOut,
  onSyncNow,
  onUpdateSettings,
  onResetDemoData,
  onClearAllData,
  onNotify,
}: SettingsViewProps) {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const lang = settings.language;

  const handleExportCsv = () => {
    if (transactions.length === 0) {
      onNotify(t(lang, 'csvNothingTitle'), t(lang, 'csvNothingDesc'));
      return;
    }
    const csvContent = transactionsToCsv(transactions);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `dzd-transactions-${toISODate(new Date())}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    onNotify(
      t(lang, 'csvExportedTitle'),
      `${transactions.length} ${t(lang, 'entries')} · ${getCurrencyUnit(lang)}`
    );
  };

  const syncToneClass = cloudUser
    ? syncStatus === 'error'
      ? 'text-[var(--danger)]'
      : 'text-[var(--positive)]'
    : 'text-[var(--text-muted)]';

  const syncText =
    syncStatus === 'syncing'
      ? t(lang, 'syncStatusSyncing')
      : syncStatus === 'error'
        ? t(lang, 'syncStatusError')
        : cloudUser
          ? t(lang, 'syncStatusSynced')
          : t(lang, 'syncStatusLocalOnly');

  return (
    <div className="space-y-7 max-w-4xl">
      {/* Header */}
      <div className="pb-5 border-b border-[var(--border)] space-y-1">
        <h2 className="page-title">{t(lang, 'settingsTitle')}</h2>
        <p className="text-xs sm:text-[13px] text-[var(--text-muted)]">
          {t(lang, 'settingsSubtitle')}
        </p>
      </div>

      {/* Cloud Sync */}
      <section className="surface-panel p-5 sm:p-6 stagger-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            {cloudUser ? (
              <Cloud
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  syncStatus === 'error' ? 'text-[var(--danger)]' : 'text-[var(--accent)]'
                }`}
              />
            ) : (
              <CloudOff className="w-5 h-5 text-[var(--text-muted)] shrink-0 mt-0.5" />
            )}
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  {t(lang, 'cloudSyncTitle')}
                </h3>
                <span className="text-[var(--text-muted)]" aria-hidden="true">
                  ·
                </span>
                <span className={`text-xs font-medium ${syncToneClass}`}>{syncText}</span>
              </div>
              <p className="text-xs text-[var(--text-muted)] mt-1 max-w-xl leading-relaxed">
                {cloudUser
                  ? `${t(lang, 'syncedAccountLabel')} ${cloudUser.email || cloudUser.displayName || 'Google'}`
                  : t(lang, 'cloudSyncSub')}
              </p>
              {syncError && <p className="text-xs text-[var(--danger)] mt-1.5">{syncError}</p>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
            {cloudUser ? (
              <>
                {onSyncNow && (
                  <button
                    type="button"
                    disabled={syncStatus === 'syncing'}
                    onClick={onSyncNow}
                    className="btn-secondary text-xs py-2"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                    />
                    <span>{t(lang, 'syncNowBtn')}</span>
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="btn-secondary text-xs py-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{t(lang, 'signOut')}</span>
                  </button>
                )}
              </>
            ) : (
              onSignInGoogle && (
                <button
                  type="button"
                  onClick={onSignInGoogle}
                  className="btn-primary text-xs py-2"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{t(lang, 'signInGoogle')}</span>
                </button>
              )
            )}
          </div>
        </div>
      </section>

      {/* Preferences Ledger */}
      <section className="surface-panel divide-y divide-[var(--border)] stagger-2">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'languageTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'languageSub')}
            </p>
          </div>
          <div className="segmented-track self-start sm:self-auto" role="group" aria-label="Language">
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'fr', label: 'Français' },
                { code: 'ar', label: 'العربية' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => onUpdateSettings({ language: opt.code })}
                className={`segmented-btn ${lang === opt.code ? 'segmented-btn-active' : ''}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'themeTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'themeSub')}
            </p>
          </div>
          <div className="segmented-track self-start sm:self-auto" role="group" aria-label="Color theme">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`segmented-btn inline-flex items-center gap-1.5 ${
                settings.theme === 'dark' ? 'segmented-btn-active' : ''
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>{t(lang, 'darkWord')}</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`segmented-btn inline-flex items-center gap-1.5 ${
                settings.theme === 'light' ? 'segmented-btn-active' : ''
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{t(lang, 'lightWord')}</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'currencyTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'currencySub')}
            </p>
          </div>
          <div
            className="segmented-track self-start sm:self-auto"
            role="group"
            aria-label="Currency display placement"
          >
            <button
              type="button"
              dir="ltr"
              onClick={() => onUpdateSettings({ currencyStyle: 'suffix' })}
              className={`segmented-btn font-mono-num ${
                settings.currencyStyle === 'suffix' ? 'segmented-btn-active' : ''
              }`}
            >
              {formatDZD(150000, { style: 'suffix', lang })}
            </button>
            <button
              type="button"
              dir="ltr"
              onClick={() => onUpdateSettings({ currencyStyle: 'prefix' })}
              className={`segmented-btn font-mono-num ${
                settings.currencyStyle === 'prefix' ? 'segmented-btn-active' : ''
              }`}
            >
              {formatDZD(150000, { style: 'prefix', lang })}
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'defaultHomeTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'defaultHomeSub')}
            </p>
          </div>
          <div
            className="segmented-track self-start sm:self-auto"
            role="group"
            aria-label="Default overview cadence"
          >
            <button
              type="button"
              onClick={() => onUpdateSettings({ defaultOverviewMode: 'monthly' })}
              className={`segmented-btn ${
                settings.defaultOverviewMode === 'monthly' ? 'segmented-btn-active' : ''
              }`}
            >
              {t(lang, 'monthly')}
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ defaultOverviewMode: 'weekly' })}
              className={`segmented-btn ${
                settings.defaultOverviewMode === 'weekly' ? 'segmented-btn-active' : ''
              }`}
            >
              {t(lang, 'weekly')}
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'showBalancesTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'showBalancesSub')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.showBalances}
            onClick={() => onUpdateSettings({ showBalances: !settings.showBalances })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              settings.showBalances ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
            }`}
          >
            <span className="sr-only">{t(lang, 'showBalancesTitle')}</span>
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-150 ${
                settings.showBalances
                  ? lang === 'ar'
                    ? '-translate-x-5'
                    : 'translate-x-5'
                  : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <div className="p-5 sm:p-6 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'labelSampleTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'labelSampleSub')}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.showDemoBadge}
            onClick={() => onUpdateSettings({ showDemoBadge: !settings.showDemoBadge })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              settings.showDemoBadge ? 'bg-[var(--accent)]' : 'bg-[var(--border-strong)]'
            }`}
          >
            <span className="sr-only">{t(lang, 'labelSampleTitle')}</span>
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-150 ${
                settings.showDemoBadge
                  ? lang === 'ar'
                    ? '-translate-x-5'
                    : 'translate-x-5'
                  : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Data Management */}
      <section className="surface-panel divide-y divide-[var(--border)] stagger-3">
        <div className="p-5 sm:p-6">
          <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
            {t(lang, 'savedDataTitle')}
          </h3>
          <p className="text-xs text-[var(--text-muted)] mt-1 font-mono-num">
            {transactions.length} {t(lang, 'navTransactions')} · {budgets.length}{' '}
            {t(lang, 'navBudgets')} · {goals.length} {t(lang, 'navGoals')} ·{' '}
            {billsCount + slefCount} {t(lang, 'navObligations')}
          </p>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'exportCsvTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'exportCsvSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="btn-secondary text-xs py-2 self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{t(lang, 'exportCsvBtn')}</span>
          </button>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
              {t(lang, 'resetDemoTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'resetDemoSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="btn-secondary text-xs py-2 self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(lang, 'resetDemoBtn')}</span>
          </button>
        </div>

        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-[14px] font-semibold text-[var(--danger)]">
              {t(lang, 'clearDataTitle')}
            </h3>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {t(lang, 'clearDataSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="btn-secondary text-xs py-2 text-[var(--danger)] border-[var(--danger)]/35 hover:bg-[var(--danger)]/8 self-start sm:self-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t(lang, 'clearDataBtn')}</span>
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        onConfirm={onResetDemoData}
        title={t(lang, 'resetDemoTitle')}
        message={t(lang, 'resetDemoSub')}
        confirmLabel={t(lang, 'resetDemoBtn')}
        cancelLabel={t(lang, 'cancel')}
        destructive={false}
      />

      <ConfirmDialog
        open={confirmClearOpen}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={onClearAllData}
        title={t(lang, 'clearDataTitle')}
        message={t(lang, 'clearDataSub')}
        confirmLabel={t(lang, 'clearDataBtn')}
        cancelLabel={t(lang, 'cancel')}
        destructive={true}
      />
    </div>
  );
}
