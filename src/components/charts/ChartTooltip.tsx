import React from 'react';
import type { AppLanguage } from '../../types/finance';
import { formatDZD } from '../../utils/formatters';

interface TooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  dataKey?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
  showBalances: boolean;
  currencyStyle: 'suffix' | 'prefix';
  lang?: AppLanguage;
  suffix?: string;
}

export function ChartTooltip({
  active,
  payload,
  label,
  showBalances,
  currencyStyle,
  lang = 'en',
  suffix = '',
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--surface)]/92 backdrop-blur-lg px-3.5 py-2.5 shadow-[var(--shadow-md)] text-xs animate-backdrop-enter">
      {label && (
        <p className="font-semibold text-[var(--text-primary)] mb-1.5 pb-1 border-b border-[var(--border)]">
          {label}
        </p>
      )}
      <div className="space-y-1.5">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.dataKey ?? entry.name ?? idx}`}
            className="flex items-center justify-between gap-6"
          >
            <span className="flex items-center gap-2 text-[var(--text-secondary)]">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color ?? 'var(--accent)' }}
              />
              <span>{entry.name}</span>
            </span>
            <span
              dir={lang === 'ar' ? 'auto' : 'ltr'}
              className="font-mono-num font-semibold text-[var(--text-primary)]"
            >
              {typeof entry.value === 'number'
                ? suffix
                  ? `${entry.value}${suffix}`
                  : formatDZD(entry.value, {
                      masked: !showBalances,
                      style: currencyStyle,
                      lang,
                    })
                : String(entry.value ?? '')}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
