import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  CornerDownLeft,
  Eye,
  EyeOff,
  Languages,
  LayoutDashboard,
  MessageSquareText,
  Moon,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Sun,
  Target,
} from 'lucide-react';
import type { AppLanguage, AppSettings, NavSection, Transaction } from '../../types/finance';
import { formatDZD, formatShortDate } from '../../utils/formatters';
import { t, translateCategory } from '../../utils/i18n';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  transactions: Transaction[];
  onNavigate: (section: NavSection) => void;
  onOpenAddTransaction: () => void;
  onEditTransaction: (tx: Transaction) => void;
  onToggleBalances: () => void;
  onToggleTheme: () => void;
  onChangeLanguage: (lang: AppLanguage) => void;
}

interface CommandItem {
  id: string;
  group: 'actions' | 'pages' | 'transactions';
  label: string;
  subtitle?: string;
  rightText?: string;
  rightTone?: 'positive' | 'default';
  shortcut?: string;
  icon: React.ReactNode;
  keywords: string;
  run: () => void;
}

const COPY: Record<
  AppLanguage,
  {
    placeholder: string;
    actions: string;
    pages: string;
    transactions: string;
    noResults: string;
    switchTheme: string;
    switchLangFr: string;
    switchLangEn: string;
    switchLangAr: string;
    hintMove: string;
    hintSelect: string;
    hintClose: string;
  }
> = {
  en: {
    placeholder: 'Search actions, pages, or transactions...',
    actions: 'Quick Actions',
    pages: 'Navigate',
    transactions: 'Recent Transactions',
    noResults: 'No matching results',
    switchTheme: 'Switch Theme',
    switchLangFr: 'Switch language to Français',
    switchLangEn: 'Switch language to English',
    switchLangAr: 'Switch language to العربية',
    hintMove: 'Navigate',
    hintSelect: 'Open',
    hintClose: 'Close',
  },
  fr: {
    placeholder: 'Rechercher une action, page ou opération...',
    actions: 'Actions rapides',
    pages: 'Navigation',
    transactions: 'Opérations récentes',
    noResults: 'Aucun résultat',
    switchTheme: 'Changer de thème',
    switchLangFr: 'Passer en Français',
    switchLangEn: 'Passer en English',
    switchLangAr: 'Passer en العربية',
    hintMove: 'Naviguer',
    hintSelect: 'Ouvrir',
    hintClose: 'Fermer',
  },
  ar: {
    placeholder: 'ابحث عن إجراء أو صفحة أو معاملة...',
    actions: 'إجراءات سريعة',
    pages: 'التنقل',
    transactions: 'أحدث المعاملات',
    noResults: 'لا توجد نتائج مطابقة',
    switchTheme: 'تغيير المظهر',
    switchLangFr: 'التبديل إلى الفرنسية',
    switchLangEn: 'التبديل إلى الإنجليزية',
    switchLangAr: 'التبديل إلى العربية',
    hintMove: 'تنقل',
    hintSelect: 'فتح',
    hintClose: 'إغلاق',
  },
};

export function CommandPalette({
  open,
  onClose,
  settings,
  transactions,
  onNavigate,
  onOpenAddTransaction,
  onEditTransaction,
  onToggleBalances,
  onToggleTheme,
  onChangeLanguage,
}: CommandPaletteProps) {
  const lang = settings.language;
  const copy = COPY[lang];
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const q = query.trim().toLowerCase();

    const baseActions: CommandItem[] = [
      {
        id: 'act-add-tx',
        group: 'actions',
        label: t(lang, 'addTransaction'),
        shortcut: 'N',
        icon: <Plus className="w-4 h-4 text-[var(--accent)]" />,
        keywords: 'add new transaction expense income create معاملة إضافة',
        run: () => {
          onClose();
          onOpenAddTransaction();
        },
      },
      {
        id: 'act-toggle-balances',
        group: 'actions',
        label: settings.showBalances
          ? t(lang, 'hideBalances')
          : t(lang, 'showBalances'),
        shortcut: 'B',
        icon: settings.showBalances ? (
          <EyeOff className="w-4 h-4 text-[var(--text-muted)]" />
        ) : (
          <Eye className="w-4 h-4 text-[var(--accent)]" />
        ),
        keywords: 'hide show privacy mask balance رصيد إخفاء إظهار',
        run: () => {
          onToggleBalances();
          onClose();
        },
      },
      {
        id: 'act-toggle-theme',
        group: 'actions',
        label: copy.switchTheme,
        subtitle: settings.theme === 'dark' ? 'Dark → Light' : 'Light → Dark',
        icon:
          settings.theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[var(--warning)]" />
          ) : (
            <Moon className="w-4 h-4 text-[var(--text-muted)]" />
          ),
        keywords: 'theme dark light appearance mode مظهر داكن فاتح',
        run: () => {
          onToggleTheme();
          onClose();
        },
      },
    ];

    if (lang !== 'en') {
      baseActions.push({
        id: 'act-lang-en',
        group: 'actions',
        label: copy.switchLangEn,
        icon: <Languages className="w-4 h-4 text-[var(--text-muted)]" />,
        keywords: 'english lang language en',
        run: () => {
          onChangeLanguage('en');
          onClose();
        },
      });
    }
    if (lang !== 'fr') {
      baseActions.push({
        id: 'act-lang-fr',
        group: 'actions',
        label: copy.switchLangFr,
        icon: <Languages className="w-4 h-4 text-[var(--text-muted)]" />,
        keywords: 'french français lang language fr',
        run: () => {
          onChangeLanguage('fr');
          onClose();
        },
      });
    }
    if (lang !== 'ar') {
      baseActions.push({
        id: 'act-lang-ar',
        group: 'actions',
        label: copy.switchLangAr,
        icon: <Languages className="w-4 h-4 text-[var(--text-muted)]" />,
        keywords: 'arabic عربية lang language ar rtl',
        run: () => {
          onChangeLanguage('ar');
          onClose();
        },
      });
    }

    const pages: CommandItem[] = [
      { id: 'overview', label: t(lang, 'navOverview'), icon: <LayoutDashboard className="w-4 h-4" /> },
      { id: 'transactions', label: t(lang, 'navTransactions'), icon: <ArrowLeftRight className="w-4 h-4" /> },
      { id: 'obligations', label: t(lang, 'navObligations'), icon: <CalendarClock className="w-4 h-4" /> },
      { id: 'analytics', label: t(lang, 'navAnalytics'), icon: <BarChart3 className="w-4 h-4" /> },
      { id: 'budgets', label: t(lang, 'navBudgets'), icon: <Target className="w-4 h-4" /> },
      { id: 'goals', label: t(lang, 'navGoals'), icon: <PiggyBank className="w-4 h-4" /> },
      { id: 'assistant', label: t(lang, 'navAssistant'), icon: <MessageSquareText className="w-4 h-4" /> },
      { id: 'settings', label: t(lang, 'navSettings'), icon: <Settings className="w-4 h-4" /> },
    ].map((p) => ({
      id: `page-${p.id}`,
      group: 'pages' as const,
      label: p.label,
      icon: <span className="text-[var(--text-muted)]">{p.icon}</span>,
      keywords: `${p.id} ${p.label}`,
      run: () => {
        onNavigate(p.id as NavSection);
        onClose();
      },
    }));

    const txItems: CommandItem[] = [...transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .filter((tx) => {
        if (!q) return true;
        const catLabel = translateCategory(tx.category, lang).toLowerCase();
        return (
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          catLabel.includes(q) ||
          (tx.description ?? '').toLowerCase().includes(q) ||
          String(tx.amount).includes(q)
        );
      })
      .slice(0, q ? 8 : 5)
      .map((tx) => {
        const isIncome = tx.type === 'income';
        return {
          id: `tx-${tx.id}`,
          group: 'transactions' as const,
          label: tx.title,
          subtitle: `${translateCategory(tx.category, lang)} · ${formatShortDate(tx.date, lang)}`,
          rightText: formatDZD(isIncome ? tx.amount : -tx.amount, {
            masked: !settings.showBalances,
            signed: true,
            style: settings.currencyStyle,
            lang,
          }),
          rightTone: isIncome ? ('positive' as const) : ('default' as const),
          icon: <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />,
          keywords: tx.title,
          run: () => {
            onClose();
            onEditTransaction(tx);
          },
        };
      });

    const filteredActions = q
      ? baseActions.filter((item) =>
          `${item.label} ${item.subtitle ?? ''} ${item.keywords}`
            .toLowerCase()
            .includes(q)
        )
      : baseActions;

    const filteredPages = q
      ? pages.filter((item) =>
          `${item.label} ${item.keywords}`.toLowerCase().includes(q)
        )
      : pages;

    return [...filteredActions, ...filteredPages, ...txItems];
  }, [
    query,
    lang,
    settings.showBalances,
    settings.theme,
    settings.currencyStyle,
    transactions,
    copy,
    onClose,
    onOpenAddTransaction,
    onToggleBalances,
    onToggleTheme,
    onChangeLanguage,
    onNavigate,
    onEditTransaction,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length ? (prev - 1 + items.length) % items.length : 0
        );
      } else if (e.key === 'Enter' && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].run();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, items, activeIndex, onClose]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector(`[data-cmd-index="${activeIndex}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open]);

  if (!open) return null;

  const groups: Array<{ key: CommandItem['group']; title: string }> = [
    { key: 'actions', title: copy.actions },
    { key: 'pages', title: copy.pages },
    { key: 'transactions', title: copy.transactions },
  ];

  let runningIndex = -1;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-4 bg-black/58 backdrop-blur-[6px] animate-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-[var(--radius-lg)] border border-[var(--border-strong)] bg-[var(--surface)]/95 backdrop-blur-xl shadow-[var(--shadow-lg)] overflow-hidden animate-modal-enter">
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 sm:px-5 py-3.5 border-b border-[var(--border)]">
          <Search className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={copy.placeholder}
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none min-w-0"
          />
          <kbd className="kbd-cap shrink-0">ESC</kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[54vh] overflow-y-auto p-2 space-y-2">
          {items.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)]">
              {copy.noResults}
            </div>
          ) : (
            groups.map((g) => {
              const groupItems = items.filter((item) => item.group === g.key);
              if (groupItems.length === 0) return null;
              return (
                <div key={g.key} className="space-y-0.5">
                  <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-[var(--text-muted)]">
                    {g.title}
                  </p>
                  {groupItems.map((item) => {
                    runningIndex += 1;
                    const idx = runningIndex;
                    const isActive = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-cmd-index={idx}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.run}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-[var(--radius-md)] text-start transition-colors duration-100 ${
                          isActive
                            ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[inset_0_0_0_1px_var(--border-accent)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="shrink-0">{item.icon}</span>
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-[var(--text-primary)] truncate">
                              {item.label}
                            </p>
                            {item.subtitle && (
                              <p className="text-[11px] text-[var(--text-muted)] truncate">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.rightText && (
                            <span
                              dir={lang === 'ar' ? 'rtl' : 'ltr'}
                              className={`text-xs font-mono-num font-semibold tabular-nums ${
                                item.rightTone === 'positive'
                                  ? 'text-[var(--positive)]'
                                  : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {item.rightText}
                            </span>
                          )}
                          {item.shortcut && <kbd className="kbd-cap">{item.shortcut}</kbd>}
                          {isActive && !item.rightText && (
                            <CornerDownLeft className="w-3.5 h-3.5 text-[var(--accent)]" />
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="px-4 py-2.5 border-t border-[var(--border)] bg-[var(--surface-subtle)]/70 flex items-center justify-between gap-4 text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-cap">↑↓</kbd>
              <span>{copy.hintMove}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="kbd-cap">↵</kbd>
              <span>{copy.hintSelect}</span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1">
            <kbd className="kbd-cap">Esc</kbd>
            <span>{copy.hintClose}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
