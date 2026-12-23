import type { AppLanguage, Transaction } from '../types/finance';

export interface FormatDZDOptions {
  masked?: boolean;
  compact?: boolean;
  signed?: boolean;
  style?: 'suffix' | 'prefix';
  lang?: AppLanguage;
}

function getDateLocale(lang: AppLanguage = 'en'): string {
  if (lang === 'fr') return 'fr-FR';
  if (lang === 'ar') return 'ar-DZ-u-nu-latn';
  return 'en-US';
}

export function getCurrencyUnit(lang: AppLanguage = 'en'): string {
  return lang === 'ar' ? 'دج' : 'DZD';
}

/**
 * Formats integer Algerian Dinar (DZD) amounts cleanly.
 * Examples: "1,500 DZD", "25,000 DZD", or "15,000 دج" in Arabic.
 */
export function formatDZD(
  amount: number,
  options: FormatDZDOptions = {}
): string {
  const {
    masked = false,
    compact = false,
    signed = false,
    style = 'suffix',
    lang = 'en',
  } = options;
  const unit = getCurrencyUnit(lang);

  if (masked) {
    if (lang === 'ar') {
      return `•••••• ${unit}`;
    }
    return style === 'prefix' ? `${unit} ••••••` : `•••••• ${unit}`;
  }

  const rounded = Math.round(amount);
  const absValue = Math.abs(rounded);

  let numberStr: string;
  if (compact && absValue >= 1_000_000) {
    const m = absValue / 1_000_000;
    numberStr = `${Number.isInteger(m) ? m.toFixed(0) : m.toFixed(1)}M`;
  } else if (compact && absValue >= 10_000) {
    const k = absValue / 1_000;
    numberStr = `${Number.isInteger(k) ? k.toFixed(0) : k.toFixed(1)}K`;
  } else {
    numberStr = absValue.toLocaleString('en-US', {
      maximumFractionDigits: 0,
    });
  }

  const sign = signed ? (rounded > 0 ? '+' : rounded < 0 ? '-' : '') : rounded < 0 ? '-' : '';
  if (lang === 'ar') {
    const numeral = sign ? `\u2066${sign}${numberStr}\u2069` : numberStr;
    return style === 'prefix' ? `${unit} ${numeral}` : `${numeral} ${unit}`;
  }
  return style === 'prefix'
    ? `${sign}${unit} ${numberStr}`
    : `${sign}${numberStr} ${unit}`;
}

/**
 * Parses a user-entered string into a strict positive integer DZD amount.
 * Returns null if invalid, zero, negative, or non-integer.
 */
export function parseDZDInput(raw: string): number | null {
  const cleaned = raw.replace(/[\s,]/g, '').trim();
  if (!cleaned || !/^\d+$/.test(cleaned)) {
    return null;
  }
  const value = Number.parseInt(cleaned, 10);
  if (!Number.isSafeInteger(value) || value <= 0) {
    return null;
  }
  return value;
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function toYearMonth(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function formatDisplayDate(
  isoDate: string,
  lang: AppLanguage = 'en'
): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString(getDateLocale(lang), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(
  isoDate: string,
  lang: AppLanguage = 'en'
): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return isoDate;
  return date.toLocaleDateString(getDateLocale(lang), {
    month: 'short',
    day: 'numeric',
  });
}

export function formatMonthLabel(
  yearMonth: string,
  lang: AppLanguage = 'en'
): string {
  const parts = yearMonth.split('-');
  if (parts.length !== 2) return yearMonth;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const date = new Date(year, month, 1);
  if (Number.isNaN(date.getTime())) return yearMonth;
  return date.toLocaleDateString(getDateLocale(lang), {
    month: 'short',
    year: 'numeric',
  });
}

function escapeCsvCell(value: string): string {
  const needsQuotes = /[",\n\r]/.test(value);
  const safe = value.replace(/"/g, '""');
  return needsQuotes ? `"${safe}"` : safe;
}

export function transactionsToCsv(transactions: Transaction[]): string {
  const header = ['Date', 'Title', 'Type', 'Category', 'Amount (DZD)', 'Source', 'Description'];
  const rows = transactions.map((t) => [
    escapeCsvCell(t.date),
    escapeCsvCell(t.title),
    escapeCsvCell(t.type),
    escapeCsvCell(t.category),
    String(Math.round(t.amount)),
    escapeCsvCell(t.isDemo ? 'Sample' : 'User'),
    escapeCsvCell(t.description ?? ''),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}
