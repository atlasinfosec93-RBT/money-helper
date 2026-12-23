import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { AppLanguage } from '../../types/finance';
import { formatDZD } from '../../utils/formatters';
import { ChartTooltip } from './ChartTooltip';

export interface DonutSlice {
  name: string;
  value: number;
  color: string;
  percentage?: number;
}

interface RoundDonutChartProps {
  slices: DonutSlice[];
  centerLabel: string;
  centerValue: string;
  showBalances: boolean;
  currencyStyle: 'suffix' | 'prefix';
  lang?: AppLanguage;
  heightClass?: string;
  innerRadius?: number;
  outerRadius?: number;
  showLegend?: boolean;
  layout?: 'row' | 'stacked';
}

export function RoundDonutChart({
  slices,
  centerLabel,
  centerValue,
  showBalances,
  currencyStyle,
  lang = 'en',
  heightClass = 'h-48',
  innerRadius = 52,
  outerRadius = 70,
  showLegend = true,
  layout = 'row',
}: RoundDonutChartProps) {
  const nonZeroSlices = slices.filter((s) => s.value > 0);
  const total = nonZeroSlices.reduce((sum, s) => sum + s.value, 0);
  const hasValues = nonZeroSlices.length > 0;
  const chartData = hasValues
    ? nonZeroSlices
    : [{ name: '0', value: 1, color: 'rgba(132,142,154,0.18)' }];

  return (
    <div
      className={
        layout === 'stacked'
          ? 'flex flex-col items-center gap-5'
          : 'flex flex-col sm:flex-row items-center gap-4'
      }
    >
      <div
        dir="ltr"
        className={`relative shrink-0 ${
          layout === 'stacked' ? 'w-44' : 'w-full sm:w-36'
        } ${heightClass}`}
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="value"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={innerRadius}
              outerRadius={outerRadius}
              paddingAngle={nonZeroSlices.length > 1 ? 2.5 : 0}
              cornerRadius={hasValues ? 4 : 0}
              stroke="none"
              isAnimationActive={false}
            >
              {chartData.map((entry, idx) => (
                <Cell key={`${entry.name}-${idx}`} fill={entry.color} />
              ))}
            </Pie>
            {hasValues && (
              <Tooltip
                content={
                  <ChartTooltip
                    showBalances={showBalances}
                    currencyStyle={currencyStyle}
                    lang={lang}
                  />
                }
              />
            )}
          </PieChart>
        </ResponsiveContainer>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
          <span className="text-[10px] font-medium text-[var(--text-muted)] tracking-wide">
            {centerLabel}
          </span>
          <span
            dir={lang === 'ar' ? 'auto' : 'ltr'}
            className="mt-0.5 text-xs sm:text-[13px] font-semibold font-mono-num text-[var(--text-primary)] leading-tight"
          >
            {centerValue}
          </span>
        </div>
      </div>

      {showLegend && nonZeroSlices.length > 0 && (
        <ul className="flex-1 w-full divide-y divide-[var(--border)] min-w-0">
          {nonZeroSlices.map((slice) => {
            const pct =
              slice.percentage !== undefined
                ? slice.percentage
                : total > 0
                  ? Math.round((slice.value / total) * 1000) / 10
                  : 0;
            return (
              <li
                key={slice.name}
                className="flex items-center justify-between gap-2.5 py-2 text-xs"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="text-[var(--text-secondary)] leading-snug">
                    {slice.name}
                  </span>
                </span>
                <span
                  dir={lang === 'ar' ? 'auto' : 'ltr'}
                  className="text-[11px] font-mono-num text-[var(--text-primary)] whitespace-nowrap shrink-0"
                >
                  {formatDZD(slice.value, {
                    masked: !showBalances,
                    style: currencyStyle,
                    lang,
                  })}
                  <span className="text-[var(--text-muted)]"> · {pct}%</span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
