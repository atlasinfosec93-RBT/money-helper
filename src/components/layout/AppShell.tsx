import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  BarChart3,
  CalendarClock,
  Cloud,
  CloudOff,
  Eye,
  EyeOff,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  PiggyBank,
  Plus,
  Settings,
  Target,
  X,
} from 'lucide-react';
import type { AppLanguage, NavSection } from '../../types/finance';
import { getCurrencyUnit } from '../../utils/formatters';
import { t, type TranslationKey } from '../../utils/i18n';

interface NavItem {
  id: NavSection;
  labelKey: TranslationKey;
  shortLabelKey?: TranslationKey;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { id: 'overview', labelKey: 'navOverview', icon: LayoutDashboard },
  { id: 'transactions', labelKey: 'navTransactions', icon: ArrowLeftRight },
  {
    id: 'obligations',
    labelKey: 'navObligations',
    shortLabelKey: 'navObligationsShort',
    icon: CalendarClock,
  },
  { id: 'analytics', labelKey: 'navAnalytics', icon: BarChart3 },
];

const PLANNING_NAV: NavItem[] = [
  { id: 'budgets', labelKey: 'navBudgets', icon: Target },
  {
    id: 'goals',
    labelKey: 'navGoals',
    shortLabelKey: 'navGoalsShort',
    icon: PiggyBank,
  },
  {
    id: 'assistant',
    labelKey: 'navAssistant',
    shortLabelKey: 'navAssistantShort',
    icon: MessageSquareText,
  },
  { id: 'settings', labelKey: 'navSettings', icon: Settings },
];

const ALL_NAV_ITEMS: NavItem[] = [...PRIMARY_NAV, ...PLANNING_NAV];

const MOBILE_TAB_ITEMS: NavItem[] = [
  PRIMARY_NAV[0],
  PRIMARY_NAV[1],
  PRIMARY_NAV[2],
  PLANNING_NAV[0],
  PLANNING_NAV[2],
];

const LANGUAGES: Array<{ code: AppLanguage; label: string }> = [
  { code: 'en', label: 'EN' },
  { code: 'fr', label: 'FR' },
  { code: 'ar', label: 'AR' },
];

export interface CloudUserSummary {
  email: string;
  syncState: 'local' | 'syncing' | 'synced' | 'error';
}

interface AppShellProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  showBalances: boolean;
  onToggleBalances: () => void;
  onOpenAddTransaction: () => void;
  hasDemoData: boolean;
  showDemoBadge: boolean;
  cloudUser?: CloudUserSummary | null;
  children: React.ReactNode;
}

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 rounded-[var(--radius-sm)] bg-[var(--text-primary)] text-[var(--background)] flex items-center justify-center shrink-0"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M2.5 3.5H7.2C9.85 3.5 11.5 5.25 11.5 8C11.5 10.75 9.85 12.5 7.2 12.5H2.5V3.5Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M13.5 3.5V12.5"
          stroke="var(--accent)"
          strokeWidth="1.75"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function AppShell({
  activeSection,
  onSelectSection,
  language,
  onChangeLanguage,
  showBalances,
  onToggleBalances,
  onOpenAddTransaction,
  hasDemoData,
  showDemoBadge,
  cloudUser,
  children,
}: AppShellProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const activeItem =
    ALL_NAV_ITEMS.find((item) => item.id === activeSection) ?? ALL_NAV_ITEMS[0];

  const locale =
    language === 'ar'
      ? 'ar-DZ-u-nu-latn'
      : language === 'fr'
        ? 'fr-FR'
        : 'en-US';
  const todayFormatted = new Date().toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const handleNavClick = (id: NavSection) => {
    onSelectSection(id);
    setMobileMenuOpen(false);
  };

  const currencyDisplay = getCurrencyUnit(language);

  const renderNavList = (items: NavItem[], mobile = false) => (
    <div className="space-y-0.5">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => handleNavClick(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`group relative w-full flex items-center justify-between gap-3 px-3 ${
              mobile ? 'py-3 text-sm' : 'py-2 text-[13px]'
            } rounded-[var(--radius-md)] font-medium transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              isActive
                ? 'bg-[var(--surface-elevated)] text-[var(--text-primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon
                className={`w-4 h-4 shrink-0 transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-muted)] group-hover:text-[var(--text-secondary)]'
                }`}
              />
              <span className="truncate">{t(language, item.labelKey)}</span>
            </span>
            {isActive && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
              />
            )}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--background)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[244px] lg:shrink-0 border-e border-[var(--border)] bg-[var(--surface-subtle)] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-[var(--border)]">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="flex items-center gap-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[var(--radius-sm)] py-1"
          >
            <BrandMark />
            <span className="flex items-baseline gap-1.5 min-w-0">
              <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
                {currencyDisplay}
              </span>
              <span className="text-[11px] font-medium text-[var(--text-muted)] whitespace-nowrap">
                {t(language, 'brandTag')}
              </span>
            </span>
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-6 overflow-y-auto" aria-label="Main navigation">
          {renderNavList(PRIMARY_NAV)}
          <div className="pt-5 border-t border-[var(--border)]">
            {renderNavList(PLANNING_NAV)}
          </div>
        </nav>

        <div className="px-5 py-4 border-t border-[var(--border)] text-xs text-[var(--text-muted)] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span>{t(language, 'currencyLabel')}</span>
            <span
              dir="auto"
              className="font-mono-num text-[11px] font-semibold text-[var(--text-primary)]"
            >
              {currencyDisplay}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleNavClick('settings')}
            className="w-full flex items-center gap-2 text-[11px] text-start text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors rounded-[var(--radius-sm)] py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {cloudUser ? (
              <>
                <Cloud className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="truncate">{cloudUser.email}</span>
              </>
            ) : (
              <>
                <CloudOff className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">{t(language, 'syncStatusLocalOnly')}</span>
              </>
            )}
          </button>
          {hasDemoData && showDemoBadge && (
            <p className="text-[11px] text-[var(--text-muted)]">
              {t(language, 'savedOnDevice')}
            </p>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px] animate-backdrop-enter"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 w-[280px] max-w-[84vw] bg-[var(--surface)] border-e border-[var(--border)] flex flex-col h-full shadow-[var(--shadow-lg)] animate-view-enter">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[var(--border)]">
              <div className="flex items-center gap-2.5">
                <BrandMark />
                <span className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
                  {currencyDisplay} {t(language, 'brandTag')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label={t(language, 'closeMenu')}
                className="p-2 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] min-w-[40px] min-h-[40px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav
              className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
              aria-label="Mobile navigation links"
            >
              {renderNavList(PRIMARY_NAV, true)}
              <div className="pt-4 border-t border-[var(--border)]">
                {renderNavList(PLANNING_NAV, true)}
              </div>
            </nav>
            <div className="p-4 border-t border-[var(--border)] space-y-3">
              <div
                className="segmented-track w-full grid grid-cols-3"
                role="group"
                aria-label="Language selector"
              >
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => onChangeLanguage(l.code)}
                    className={`segmented-btn min-h-[36px] ${
                      language === l.code ? 'segmented-btn-active' : ''
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  onToggleBalances();
                  setMobileMenuOpen(false);
                }}
                className="btn-secondary w-full min-h-[42px]"
              >
                {showBalances ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                    <span>{t(language, 'hideBalances')}</span>
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>{t(language, 'showBalances')}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header */}
        <header
          className={`sticky top-0 z-30 h-14 lg:h-16 px-4 sm:px-6 lg:px-10 border-b transition-colors duration-200 flex items-center justify-between gap-3 ${
            isScrolled
              ? 'border-[var(--border-strong)] bg-[var(--surface)]/92 backdrop-blur-md'
              : 'border-[var(--border)] bg-[var(--background)]/88 backdrop-blur-sm'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t(language, 'openMenu')}
              className="lg:hidden p-2 -ms-2 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-baseline gap-3 min-w-0">
              <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-[var(--text-primary)] truncate">
                {t(language, activeItem.labelKey)}
              </h1>
              <span
                className="hidden sm:inline-block w-px h-3 bg-[var(--border-strong)] self-center"
                aria-hidden="true"
              />
              <span className="hidden sm:inline text-xs text-[var(--text-muted)] whitespace-nowrap font-mono-num">
                {todayFormatted}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div
              className="segmented-track"
              role="group"
              aria-label="Language"
            >
              {LANGUAGES.map((l) => (
                <button
                  key={l.code}
                  type="button"
                  onClick={() => onChangeLanguage(l.code)}
                  className={`segmented-btn px-2 py-1 text-[11px] ${
                    language === l.code ? 'segmented-btn-active' : ''
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleBalances}
              aria-label={
                showBalances
                  ? t(language, 'hideBalances')
                  : t(language, 'showBalances')
              }
              className="hidden sm:inline-flex btn-secondary py-1.5 px-3 text-xs"
            >
              {showBalances ? (
                <>
                  <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <span>{t(language, 'hideBalances')}</span>
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>{t(language, 'showBalances')}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenAddTransaction}
              className="btn-primary px-3 sm:px-3.5 py-2 text-xs sm:text-[13px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">
                {t(language, 'addTransaction')}
              </span>
              <span className="sm:hidden">{t(language, 'addShort')}</span>
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-10 py-6 sm:py-7 lg:py-9 pb-24 lg:pb-12 max-w-[1440px] w-full mx-auto">
          <div key={activeSection} className="animate-view-enter">
            {children}
          </div>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-md px-1.5 pt-1 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
        >
          <div className="grid grid-cols-5 gap-0.5">
            {MOBILE_TAB_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-[var(--radius-sm)] text-[10px] font-medium transition-colors min-h-[48px] min-w-0 ${
                    isActive
                      ? 'text-[var(--accent)] font-semibold'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isActive && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-3 h-[2px] rounded-full bg-[var(--accent)]"
                    />
                  )}
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate max-w-full">
                    {t(language, item.shortLabelKey ?? item.labelKey)}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
