// src/utils/chartOptions.ts
import type { TooltipItem } from 'chart.js';
import { formatBaht } from './formatters';
import { tc } from '@/constants/theme';

const getTooltipOptions = () => ({
  backgroundColor: tc('surface'),
  titleColor:      tc('ink-display'),
  bodyColor:       tc('gray-300'),
  borderColor:     tc('line'),
  borderWidth: 1,
  padding: 12,
  cornerRadius: 0,
});

const formatTickValue = (v: number): string => {
  if (v === 0) return '0';
  const sign = v < 0 ? '−' : '';
  const abs = Math.abs(v);
  if (abs >= 1000000) return `${sign}${(abs / 1000000).toFixed(1)}M`;
  if (abs >= 1000) return `${sign}${(abs / 1000).toFixed(1)}k`;
  return `${sign}${abs.toLocaleString()}`;
};

const getScaleOptions = (autoSkip: boolean) => ({
  x: {
    ticks: {
      color: tc('ink-body'),
      font: { size: 11 },
      maxRotation: 90,
      minRotation: 0,
      autoSkip: autoSkip,
      autoSkipPadding: 15,
    },
    grid: {
      display: true,
      color: tc('ink-body', 0.05),
      drawTicks: false,
    },
    border: { display: false },
  },
  y: {
    type: 'linear' as const,
    grace: '15%',
    ticks: {
      color: tc('ink-body'),
      font: { size: 11, weight: '500' },
      padding: 8,
      maxTicksLimit: 12,
      callback: (v: number | string) => typeof v === 'number' ? formatTickValue(v) : v,
    },
    grid: { 
      color: tc('ink-body', 0.12),
      lineWidth: 1,
      drawTicks: false,
    },
    border: { 
      display: true, 
      color: tc('ink-body', 0.2),
      dash: [4, 4] 
    },
  },
});

// Income, expense and net cashflow are all baht, so they share one axis (two axes put their zeros at different heights).
export const getAxisChartOptions = (autoSkip = true) => {
  return {
    maintainAspectRatio: false,
    interaction: { mode: 'index' as const, intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        ...getTooltipOptions(),
        callbacks: {
          label: (ctx: TooltipItem<'bar' | 'line'>) => ` ${ctx.dataset.label}: ${formatBaht(ctx.parsed.y as number)}`,
        },
      },
    },
    maxBarThickness: 80,
    barPercentage: 0.6,
    categoryPercentage: 0.8,
    scales: getScaleOptions(autoSkip),
  };
};
