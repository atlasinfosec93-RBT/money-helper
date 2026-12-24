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
  Moon,
  PiggyBank,
  Plus,
  Search,
  Settings,
  Sun,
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

const MOBILE_DOCK_LEFT: NavItem[] = [PRIMARY_NAV[0], PRIMARY_NAV[1]];
const MOBILE_DOCK_RIGHT: NavItem[] = [PRIMARY_NAV[2], PLANNING_NAV[0]];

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
  theme?: 'dark' | 'light';
  onToggleTheme?: () => void;
  onOpenAddTransaction: () => void;
  onOpenCommandPalette?: () => void;
  hasDemoData: boolean;
  showDemoBadge: boolean;
  cloudUser?: CloudUserSummary | null;
  children: React.ReactNode;
}

function BrandMark() {
  return (
    <span
      aria-hidden="true"
      className="w-7 h-7 rounded-[var(--radius-sm)] bg-[var(--text-primary)] text-[var(--background)] shadow-[var(--shadow-sm)] flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105"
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
  theme = 'dark',
  onToggleTheme,
  onOpenAddTransaction,
  onOpenCommandPalette,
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

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeSection]);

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
            } rounded-[var(--radius-md)] font-medium transition-all duration-200 ease-[var(--ease-out-expo)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
              isActive
                ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold shadow-[inset_0_0_0_1px_var(--border-accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] hover:translate-x-0.5 rtl:hover:-translate-x-0.5'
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
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--background)] text-[var(--text-primary)]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[224px] xl:w-[244px] lg:shrink-0 border-e border-[var(--border)] bg-[var(--surface-subtle)] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center border-b border-[var(--border)]">
          <button
            type="button"
            onClick={() => handleNavClick('overview')}
            className="group flex items-center gap-2.5 text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[var(--radius-sm)] py-1"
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

        {onOpenCommandPalette && (
          <div className="px-3 pt-4">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open quick command palette"
              className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)]/70 hover:bg-[var(--surface)] hover:border-[var(--border-strong)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
            >
              <span className="flex items-center gap-2 min-w-0">
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {language === 'ar' ? 'بحث سريع...' : language === 'fr' ? 'Recherche...' : 'Quick find...'}
                </span>
              </span>
              <kbd dir="ltr" className="kbd-cap shrink-0">⌘K</kbd>
            </button>
          </div>
        )}

        <nav className="flex-1 px-3 py-4 space-y-6 overflow-y-auto" aria-label="Main navigation">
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
          <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1">
                <kbd dir="ltr" className="kbd-cap min-w-[1.1rem] h-[1.1rem] text-[9px]">N</kbd>
                <span>{language === 'ar' ? 'جديد' : language === 'fr' ? 'Ajout' : 'New'}</span>
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd dir="ltr" className="kbd-cap min-w-[1.1rem] h-[1.1rem] text-[9px]">B</kbd>
                <span>{language === 'ar' ? 'إخفاء' : language === 'fr' ? 'Masq.' : 'Mask'}</span>
              </span>
            </div>
            {onToggleTheme && (
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                className="p-1.5 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {theme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-[#DFC48F]" />
                ) : (
                  <Moon className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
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
          <div className="relative z-10 w-[280px] max-w-[84vw] bg-[var(--surface)] border-e border-[var(--border)] flex flex-col h-full shadow-[var(--shadow-lg)] animate-drawer-enter">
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
                className="p-2 rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {onOpenCommandPalette && (
              <div className="px-3 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onOpenCommandPalette();
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 min-h-[44px] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface-subtle)] text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Search className="w-4 h-4 shrink-0" />
                    <span className="truncate">
                      {language === 'ar' ? 'بحث سريع...' : language === 'fr' ? 'Recherche...' : 'Quick find...'}
                    </span>
                  </span>
                </button>
              </div>
            )}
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
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onToggleBalances();
                    setMobileMenuOpen(false);
                  }}
                  className="btn-secondary w-full min-h-[42px] px-2.5 text-xs"
                >
                  {showBalances ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate">
                        {language === 'ar' ? 'إخفاء' : language === 'fr' ? 'Masquer' : 'Hide'}
                      </span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span className="truncate">
                        {language === 'ar' ? 'إظهار' : language === 'fr' ? 'Afficher' : 'Show'}
                      </span>
                    </>
                  )}
                </button>
                {onToggleTheme && (
                  <button
                    type="button"
                    onClick={onToggleTheme}
                    aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                    className="btn-secondary w-full min-h-[42px] px-2.5 text-xs"
                  >
                    {theme === 'dark' ? (
                      <>
                        <Sun className="w-3.5 h-3.5 text-[#DFC48F] shrink-0" />
                        <span className="truncate">
                          {language === 'ar' ? 'فاتح' : language === 'fr' ? 'Clair' : 'Light'}
                        </span>
                      </>
                    ) : (
                      <>
                        <Moon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">
                          {language === 'ar' ? 'داكن' : language === 'fr' ? 'Sombre' : 'Dark'}
                        </span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky Top Header (Minimalist native bar on phone, full command bar on laptop) */}
        <header
          className={`sticky top-0 z-30 h-[52px] lg:h-16 px-4 sm:px-6 lg:px-10 border-b transition-all duration-300 ease-[var(--ease-out-expo)] flex items-center justify-between gap-3 ${
            isScrolled
              ? 'border-[var(--border-strong)] bg-[var(--surface)]/85 backdrop-blur-xl shadow-[0_6px_24px_-16px_rgba(0,0,0,0.28)]'
              : 'border-transparent lg:border-[var(--border)] bg-[var(--background)]/82 backdrop-blur-md'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label={t(language, 'openMenu')}
              className="lg:hidden p-2 -ms-2 rounded-xl text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-95 transition-transform min-w-[44px] min-h-[44px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-baseline gap-3 min-w-0">
              <h1 className="text-[16px] sm:text-base font-semibold tracking-tight text-[var(--text-primary)] truncate">
                {t(language, activeItem.labelKey)}
              </h1>
              <span
                className="hidden lg:inline-block w-px h-3 bg-[var(--border-strong)] self-center"
                aria-hidden="true"
              />
              <span className="hidden lg:inline text-xs text-[var(--text-muted)] whitespace-nowrap font-mono-num">
                {todayFormatted}
              </span>
            </div>
          </div>

          {/* Mobile Right Utility Icons (clean native feel) */}
          <div className="flex lg:hidden items-center gap-1 shrink-0">
            {onOpenCommandPalette && (
              <button
                type="button"
                onClick={onOpenCommandPalette}
                aria-label={
                  language === 'ar' ? 'بحث سريع' : language === 'fr' ? 'Recherche' : 'Quick find'
                }
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-95 transition-all"
              >
                <Search className="w-[18px] h-[18px]" />
              </button>
            )}
            <button
              type="button"
              onClick={onToggleBalances}
              aria-label={
                showBalances ? t(language, 'hideBalances') : t(language, 'showBalances')
              }
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:scale-95 transition-all"
            >
              {showBalances ? (
                <EyeOff className="w-[18px] h-[18px]" />
              ) : (
                <Eye className="w-[18px] h-[18px] text-[var(--accent)]" />
              )}
            </button>
          </div>

          {/* Laptop Right Action Bar */}
          <div className="hidden lg:flex items-center gap-2.5 shrink-0">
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
              title={`${showBalances ? t(language, 'hideBalances') : t(language, 'showBalances')} (B)`}
              className="inline-flex btn-secondary py-1.5 px-3 text-xs"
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
              title={`${t(language, 'addTransaction')} (N)`}
              className="btn-primary px-3.5 py-2 text-[13px]"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{t(language, 'addTransaction')}</span>
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 xl:px-10 py-5 sm:py-7 lg:py-8 pb-24 lg:pb-12 max-w-[1440px] w-full mx-auto">
          <div key={activeSection} className="animate-view-enter">
            {children}
          </div>
        </main>

        {/* Floating Native Glass Mobile Dock */}
        <nav
          aria-label="Mobile bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 pointer-events-none px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
        >
          <div className="pointer-events-auto mobile-floating-dock backdrop-blur-xl rounded-2xl px-1.5 h-[58px] grid grid-cols-5 items-center gap-0.5 max-w-md mx-auto">
            {MOBILE_DOCK_LEFT.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 h-[48px] rounded-xl text-[10px] font-medium transition-all active:scale-95 min-w-0 ${
                    isActive
                      ? 'text-[var(--accent)] font-semibold bg-[var(--accent-soft)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate max-w-full px-0.5">
                    {t(language, item.shortLabelKey ?? item.labelKey)}
                  </span>
                </button>
              );
            })}

            {/* Center Raised Quick-Add Action */}
            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={onOpenAddTransaction}
                aria-label={t(language, 'addTransaction')}
                className="w-12 h-11 rounded-xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-end)] text-[var(--accent-ink)] shadow-[var(--cta-shadow)] flex items-center justify-center active:scale-90 transition-transform"
              >
                <Plus className="w-5 h-5 stroke-[2.4]" />
              </button>
            </div>

            {MOBILE_DOCK_RIGHT.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`relative flex flex-col items-center justify-center gap-0.5 h-[48px] rounded-xl text-[10px] font-medium transition-all active:scale-95 min-w-0 ${
                    isActive
                      ? 'text-[var(--accent)] font-semibold bg-[var(--accent-soft)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  <span className="truncate max-w-full px-0.5">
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
