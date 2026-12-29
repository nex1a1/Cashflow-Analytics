// src/views/Dashboard/components/MainChart/helpers.ts
import { LegendDataset } from './types';

import { tc } from '@/constants/theme';
// ==========================================
// TITLE HELPER
// ==========================================

export function getMainChartTitle(chartViewType: string, mainChartType?: string, isBreakdown?: boolean): string {
  if (chartViewType === 'multiples') {
    return 'Category Trends';
  }
  if (isBreakdown) {
    return 'Expense Breakdown';
  }
  // Only the true 3-series (Income + Expense + Net Cashflow) view earns the "analysis" title —
  // a single expense-only series ('daily-expense') has no income/net context to analyze.
  if (mainChartType === 'combo') {
    return 'Cashflow Analysis';
  }
  if (mainChartType === 'daily-expense') {
    return 'Daily Expense';
  }
  if (mainChartType === 'bar') {
    return 'Trend Comparison';
  }
  return 'Expense by Category';
}

// ==========================================
// LEGEND HELPERS
// ==========================================

export function updateActiveCategories(catName: string, activeCats: string[], allCatNames: string[]): string[] {
  const base = activeCats.includes('ALL') ? [...allCatNames] : [...activeCats];
  const next = base.includes(catName) ? base.filter(c => c !== catName) : [...base, catName];
  return (next.length === 0 || next.length === allCatNames.length) ? ['ALL'] : next;
}

export function getDatasetIndicatorStyle(ds: LegendDataset) {
  const isLine = ds.type === 'line';
  // plan styling turns a bar's fill into a per-index function; the swatch shows its solid colour
  const bg = typeof ds.backgroundColor === 'string' ? ds.backgroundColor : undefined;
  return {
    width: isLine ? 16 : 10,
    height: isLine ? 3 : 10,
    backgroundColor: isLine
      ? (ds.borderColor || bg || tc('ink-muted'))
      : (bg || ds.borderColor || tc('ink-muted')),
  };
}
