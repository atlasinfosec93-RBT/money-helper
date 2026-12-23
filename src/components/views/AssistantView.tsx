import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ListChecks,
  Loader2,
  MessageSquareText,
  RotateCcw,
  Send,
} from 'lucide-react';
import type {
  AppSettings,
  Budget,
  SavingsGoal,
  Transaction,
} from '../../types/finance';
import {
  buildCompactLedgerContext,
  normalizeOrganizerPlan,
  type NormalizedOrganizerPlan,
  type ProposedBudgetItem,
  type ProposedGoalItem,
  type ProposedRecategorizationItem,
  type ProposedTransactionItem,
} from '../../utils/aiOrganizer';
import { formatDZD } from '../../utils/formatters';
import { t, translateCategory } from '../../utils/i18n';

export interface AiPlanApplySelection {
  transactionsToAdd: ProposedTransactionItem[];
  recategorizations: ProposedRecategorizationItem[];
  budgetsToSet: ProposedBudgetItem[];
  goalsToAdd: ProposedGoalItem[];
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface AssistantViewProps {
  transactions: Transaction[];
  budgets: Budget[];
  goals: SavingsGoal[];
  settings: AppSettings;
  onApplyAiPlan: (selection: AiPlanApplySelection) => void;
}

export function AssistantView({
  transactions,
  budgets,
  goals,
  settings,
  onApplyAiPlan,
}: AssistantViewProps) {
  const lang = settings.language;
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const currentMonth = todayIso.slice(0, 7);

  const ledgerContext = useMemo(
    () => buildCompactLedgerContext(transactions, budgets, goals, currentMonth),
    [transactions, budgets, goals, currentMonth]
  );

  const [notes, setNotes] = useState('');
  const [organizing, setOrganizing] = useState(false);
  const [organizeError, setOrganizeError] = useState<string | null>(null);
  const [plan, setPlan] = useState<NormalizedOrganizerPlan | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({});

  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [asking, setAsking] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const runOrganizer = async (mode: 'notes' | 'audit') => {
    if (mode === 'notes' && !notes.trim()) {
      setOrganizeError(t(lang, 'aiNoChangesFound'));
      return;
    }

    setOrganizing(true);
    setOrganizeError(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch('/api/ai/organize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          mode,
          notes: mode === 'notes' ? notes : '',
          language: lang,
          context: ledgerContext,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        plan?: unknown;
        error?: string;
      };

      if (!res.ok) {
        setOrganizeError(data.error || `Request failed (${res.status}).`);
        return;
      }

      const normalized = normalizeOrganizerPlan(
        data.plan,
        transactions,
        todayIso,
        currentMonth
      );

      const initialSelection: Record<string, boolean> = {};
      for (const item of normalized.transactionsToAdd) initialSelection[item.key] = true;
      for (const item of normalized.recategorizations) initialSelection[item.key] = true;
      for (const item of normalized.budgetsToSet) initialSelection[item.key] = true;
      for (const item of normalized.goalsToAdd) initialSelection[item.key] = true;

      setPlan(normalized);
      setSelectedKeys(initialSelection);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setOrganizeError('AI Organizer request timed out. Please try again.');
      } else {
        setOrganizeError('Network error while connecting to the AI Organizer.');
      }
    } finally {
      window.clearTimeout(timer);
      setOrganizing(false);
    }
  };

  const toggleItem = (key: string) => {
    setSelectedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const totalSelectedCount = useMemo(() => {
    if (!plan) return 0;
    const allKeys = [
      ...plan.transactionsToAdd.map((i) => i.key),
      ...plan.recategorizations.map((i) => i.key),
      ...plan.budgetsToSet.map((i) => i.key),
      ...plan.goalsToAdd.map((i) => i.key),
    ];
    return allKeys.filter((k) => selectedKeys[k]).length;
  }, [plan, selectedKeys]);

  const totalPlanItems = plan
    ? plan.transactionsToAdd.length +
      plan.recategorizations.length +
      plan.budgetsToSet.length +
      plan.goalsToAdd.length
    : 0;

  const handleApplyPlan = () => {
    if (!plan || totalSelectedCount === 0) return;
    onApplyAiPlan({
      transactionsToAdd: plan.transactionsToAdd.filter((i) => selectedKeys[i.key]),
      recategorizations: plan.recategorizations.filter((i) => selectedKeys[i.key]),
      budgetsToSet: plan.budgetsToSet.filter((i) => selectedKeys[i.key]),
      goalsToAdd: plan.goalsToAdd.filter((i) => selectedKeys[i.key]),
    });
    setPlan(null);
    setSelectedKeys({});
    setNotes('');
  };

  const askHelper = async (questionText?: string) => {
    const promptText = (questionText ?? chatInput).trim();
    if (!promptText || asking) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: promptText,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    if (!questionText) setChatInput('');
    setAsking(true);
    setChatError(null);

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 30000);

    try {
      const res = await fetch('/api/ai/helper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          message: promptText,
          language: lang,
          context: ledgerContext,
          history: chatMessages.slice(-6).map((m) => ({
            role: m.role,
            text: m.text,
          })),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
      };

      if (!res.ok || !data.reply) {
        setChatError(data.error || `Request failed (${res.status}).`);
        return;
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.reply!,
        },
      ]);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        setChatError('Finance Helper request timed out. Please try again.');
      } else {
        setChatError('Network error while connecting to the Finance Helper.');
      }
    } finally {
      window.clearTimeout(timer);
      setAsking(false);
    }
  };

  const fmt = (val: number, signed = false) =>
    formatDZD(val, {
      masked: !settings.showBalances,
      style: settings.currencyStyle,
      signed,
      lang,
    });

  const examplePresets = [
    { label: t(lang, 'aiExample1Label'), text: t(lang, 'aiExample1Text') },
    { label: t(lang, 'aiExample2Label'), text: t(lang, 'aiExample2Text') },
    { label: t(lang, 'aiExample3Label'), text: t(lang, 'aiExample3Text') },
  ];

  const starterPrompts = [
    t(lang, 'aiPrompt1'),
    t(lang, 'aiPrompt2'),
    t(lang, 'aiPrompt3'),
  ];

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[var(--border)]">
        <div className="space-y-1">
          <h2 className="page-title">{t(lang, 'aiPageTitle')}</h2>
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)] max-w-2xl">
            {t(lang, 'aiPageSub')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)] font-mono-num">
          <span className="whitespace-nowrap">
            {t(lang, 'totalBalance')}:{' '}
            <span
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="inline-block font-semibold text-[var(--text-primary)]"
            >
              {fmt(ledgerContext.totalBalance)}
            </span>
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            {t(lang, 'monthlyExpenses')}:{' '}
            <span
              dir={lang === 'ar' ? 'rtl' : 'ltr'}
              className="inline-block font-semibold text-[var(--text-primary)]"
            >
              {fmt(ledgerContext.monthlyExpenses)}
            </span>
          </span>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: AI Smart Organizer */}
        <section
          aria-label={t(lang, 'aiOrganizerTitle')}
          className="lg:col-span-7 surface-panel p-5 sm:p-6 space-y-5 stagger-1"
        >
          <div className="flex items-start gap-3">
            <ListChecks className="w-4 h-4 text-[var(--accent)] shrink-0 mt-1" />
            <div>
              <h3 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                {t(lang, 'aiOrganizerTitle')}
              </h3>
              <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                {t(lang, 'aiOrganizerSub')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {examplePresets.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setNotes(preset.text);
                  setOrganizeError(null);
                }}
                className="px-3 py-1.5 rounded-[var(--radius-sm)] border border-[var(--border-strong)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="ai-organizer-notes" className="sr-only">
              {t(lang, 'aiOrganizerTitle')}
            </label>
            <textarea
              id="ai-organizer-notes"
              rows={4}
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                if (organizeError) setOrganizeError(null);
              }}
              placeholder={t(lang, 'aiNotesPlaceholder')}
              className="input-field py-3 resize-y min-h-[112px] leading-relaxed"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={organizing}
              onClick={() => runOrganizer('notes')}
              className="btn-primary py-2.5"
            >
              {organizing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{t(lang, 'aiWorking')}</span>
                </>
              ) : (
                <span>{t(lang, 'aiOrganizeBtn')}</span>
              )}
            </button>

            <button
              type="button"
              disabled={organizing || (transactions.length === 0 && budgets.length === 0)}
              onClick={() => runOrganizer('audit')}
              className="btn-secondary py-2.5"
            >
              <span>{t(lang, 'aiAuditBtn')}</span>
            </button>
          </div>

          {organizeError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--danger)]/30 bg-[var(--danger)]/8 px-3.5 py-3 text-xs text-[var(--danger)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{organizeError}</span>
            </div>
          )}

          {plan && (
            <div className="pt-5 border-t border-[var(--border)] space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                    {t(lang, 'aiPreviewTitle')}
                  </h4>
                  {plan.summary && (
                    <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                      {plan.summary}
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setPlan(null);
                      setSelectedKeys({});
                    }}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    {t(lang, 'aiDiscardPlan')}
                  </button>
                  <button
                    type="button"
                    disabled={totalSelectedCount === 0}
                    onClick={handleApplyPlan}
                    className="btn-primary py-1.5 px-3 text-xs"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>
                      {t(lang, 'aiApplySelected')} ({totalSelectedCount})
                    </span>
                  </button>
                </div>
              </div>

              {totalPlanItems === 0 ? (
                <p className="text-xs text-[var(--text-muted)] py-2">
                  {t(lang, 'aiNoChangesFound')}
                </p>
              ) : (
                <div className="space-y-4">
                  {plan.transactionsToAdd.length > 0 && (
                    <div>
                      <p className="meta-label mb-2">{t(lang, 'aiNewTransactions')}</p>
                      <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                        {plan.transactionsToAdd.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:bg-[var(--surface-hover)] px-1 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedKeys[item.key])}
                                onChange={() => toggleItem(item.key)}
                                className="h-4 w-4 rounded accent-[var(--accent)]"
                              />
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                                  {item.title}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] truncate">
                                  {translateCategory(item.category, lang)} ·{' '}
                                  <span className="font-mono-num">{item.date}</span>
                                </p>
                              </div>
                            </div>
                            <span
                              dir={lang === 'ar' ? 'rtl' : 'ltr'}
                              className={`text-[13px] font-mono-num font-semibold whitespace-nowrap ${
                                item.type === 'income'
                                  ? 'text-[var(--positive)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {fmt(item.type === 'income' ? item.amount : -item.amount, true)}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {plan.recategorizations.length > 0 && (
                    <div>
                      <p className="meta-label mb-2">{t(lang, 'aiRecategorizeList')}</p>
                      <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                        {plan.recategorizations.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-start gap-3 py-2.5 cursor-pointer hover:bg-[var(--surface-hover)] px-1 transition-colors"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(selectedKeys[item.key])}
                              onChange={() => toggleItem(item.key)}
                              className="mt-0.5 h-4 w-4 rounded accent-[var(--accent)]"
                            />
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                                {item.cleanTitle ?? item.currentTitle}
                              </p>
                              <p className="text-xs text-[var(--text-muted)] flex items-center gap-1.5 flex-wrap">
                                <span>{translateCategory(item.currentCategory, lang)}</span>
                                <ArrowRight className="w-3 h-3 shrink-0 rtl:rotate-180" />
                                <span className="text-[var(--accent)] font-medium">
                                  {translateCategory(item.newCategory, lang)}
                                </span>
                              </p>
                              {item.reason && (
                                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                                  {item.reason}
                                </p>
                              )}
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {plan.budgetsToSet.length > 0 && (
                    <div>
                      <p className="meta-label mb-2">{t(lang, 'aiBudgetAdjustments')}</p>
                      <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                        {plan.budgetsToSet.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:bg-[var(--surface-hover)] px-1 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedKeys[item.key])}
                                onChange={() => toggleItem(item.key)}
                                className="h-4 w-4 rounded accent-[var(--accent)]"
                              />
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                                  {translateCategory(item.category, lang)}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] truncate">
                                  <span className="font-mono-num">{item.month}</span>
                                  {item.reason ? ` · ${item.reason}` : ''}
                                </p>
                              </div>
                            </div>
                            <span
                              dir={lang === 'ar' ? 'rtl' : 'ltr'}
                              className="text-[13px] font-mono-num font-semibold text-[var(--text-primary)] whitespace-nowrap"
                            >
                              {fmt(item.limit)}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}

                  {plan.goalsToAdd.length > 0 && (
                    <div>
                      <p className="meta-label mb-2">{t(lang, 'aiNewGoals')}</p>
                      <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                        {plan.goalsToAdd.map((item) => (
                          <label
                            key={item.key}
                            className="flex items-center justify-between gap-3 py-2.5 cursor-pointer hover:bg-[var(--surface-hover)] px-1 transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedKeys[item.key])}
                                onChange={() => toggleItem(item.key)}
                                className="h-4 w-4 rounded accent-[var(--accent)]"
                              />
                              <div className="min-w-0">
                                <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                                  {item.name}
                                </p>
                                <p className="text-xs text-[var(--text-muted)] truncate">
                                  <span className="font-mono-num">{item.targetDate}</span>
                                  {item.reason ? ` · ${item.reason}` : ''}
                                </p>
                              </div>
                            </div>
                            <span
                              dir={lang === 'ar' ? 'rtl' : 'ltr'}
                              className="text-[13px] font-mono-num font-semibold text-[var(--accent)] whitespace-nowrap"
                            >
                              {fmt(item.targetAmount)}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right: AI Finance Helper */}
        <section
          aria-label={t(lang, 'aiHelperTitle')}
          className="lg:col-span-5 surface-panel p-5 sm:p-6 flex flex-col min-h-[480px] max-h-[680px] stagger-2"
        >
          <div className="flex items-start justify-between gap-3 pb-4 border-b border-[var(--border)]">
            <div className="flex items-start gap-3">
              <MessageSquareText className="w-4 h-4 text-[var(--text-secondary)] shrink-0 mt-1" />
              <div>
                <h3 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                  {t(lang, 'aiHelperTitle')}
                </h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
                  {t(lang, 'aiHelperSub')}
                </p>
              </div>
            </div>
            {chatMessages.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setChatMessages([]);
                  setChatError(null);
                }}
                aria-label={t(lang, 'aiClearChat')}
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto py-4 space-y-3">
            {chatMessages.length === 0 ? (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                  {t(lang, 'aiHelperEmpty')}
                </p>
                <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
                  {starterPrompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={asking}
                      onClick={() => askHelper(prompt)}
                      className="w-full text-start py-3 px-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-[var(--radius-md)] px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-[var(--text-primary)] text-[var(--background)] ms-8'
                      : 'bg-[var(--surface-subtle)] border border-[var(--border)] text-[var(--text-primary)] me-6'
                  }`}
                >
                  {msg.text}
                </div>
              ))
            )}

            {asking && (
              <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] px-1 py-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
                <span>{t(lang, 'aiWorking')}</span>
              </div>
            )}

            {chatError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--danger)]/30 bg-[var(--danger)]/8 px-3 py-2.5 text-xs text-[var(--danger)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{chatError}</span>
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askHelper();
            }}
            className="pt-3 border-t border-[var(--border)] flex items-center gap-2"
          >
            <label htmlFor="ai-helper-input" className="sr-only">
              {t(lang, 'aiHelperTitle')}
            </label>
            <input
              id="ai-helper-input"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={t(lang, 'aiHelperPlaceholder')}
              className="input-field flex-1 min-w-0 py-2.5 text-xs sm:text-[13px]"
            />
            <button
              type="submit"
              disabled={asking || !chatInput.trim()}
              aria-label={t(lang, 'aiSendBtn')}
              className="btn-primary py-2.5 px-3.5"
            >
              <Send className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t(lang, 'aiSendBtn')}</span>
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
