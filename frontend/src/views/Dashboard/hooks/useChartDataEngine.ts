import { useMemo } from 'react';
import { useDashboardContext } from '../context/DashboardContext';
import { isDateInFilter } from '@/utils/dateHelpers';
import { isSingleUnitPeriod } from '@/utils/payCycle';
import { applyPlanStyle } from '../components/MainChart/futureZone';
import type { ChartSeries, PlannedSeries } from '../components/MainChart/types';
import type { SankeyChartData } from './useSankeyEngine';
import { useFutureZone } from './useFutureZone';

import { tc } from '@/constants/theme';
interface ChartDataEngineProps {
  chartViewType: string;
  isBreakdown: boolean;
  sankeyData: SankeyChartData | null;
  hiddenDatasets: string[];
}

function resolveDatasetBgColor(ds: ChartSeries, chartViewType: string, borderColor?: string): string | undefined {
  if (chartViewType !== 'bar') return ds.backgroundColor;
  if (ds.borderColor && !ds.backgroundColor?.includes('0.6')) return ds.borderColor;
  if (ds.backgroundColor?.includes('rgba')) return borderColor;
  return ds.backgroundColor;
}

function resolveDatasetBorderWidth(chartViewType: string, dashboardCategory: string | string[]): number {
  if (chartViewType !== 'line') return 0;
  return (Array.isArray(dashboardCategory) && dashboardCategory.length > 1 && !dashboardCategory.includes('ALL')) ? 3 : 4;
}

function processStandardDataset(ds: ChartSeries, { chartViewType, hiddenDatasets, dashboardCategory }: { chartViewType: string, hiddenDatasets: string[], dashboardCategory: string | string[] }): ChartSeries {
  if (ds.label === 'Cashflow') {
    return {
      ...ds,
      type: 'line',
      tension: 0,
      borderWidth: 4,
      hidden: hiddenDatasets?.includes(ds.label)
    };
  }

  const isLine = chartViewType === 'line';
  const borderColor = ds.borderColor || ds.backgroundColor;
  const bgColor = resolveDatasetBgColor(ds, chartViewType, borderColor);
  const bWidth = resolveDatasetBorderWidth(chartViewType, dashboardCategory);

  return {
    ...ds,
    type: isLine ? 'line' : 'bar',
    tension: 0,
    backgroundColor: isLine ? ds.backgroundColor : bgColor,
    borderColor,
    borderWidth: bWidth,
    borderRadius: 0,
    pointRadius: isLine ? 4 : 0,
    pointBackgroundColor: borderColor,
    pointBorderWidth: 2,
    pointBorderColor: tc('line'),
    hidden: hiddenDatasets?.includes(ds.label as string)
  };
}

export function useChartDataEngine({ chartViewType, isBreakdown, sankeyData, hiddenDatasets }: ChartDataEngineProps) {
  const { transactions, analytics, categories, filterPeriod, dashboardCategory, hideFixedExpenses, hideWantExpenses, chartGroupBy } = useDashboardContext();

  const futureZone = useFutureZone(chartViewType);

  const categoriesWithData = useMemo(() => {
    if (!categories) return new Set<string>();
    const withData = new Set<string>();
    const catLookup = new Map<string, string>();
    categories.forEach(c => catLookup.set(c.id, c.name));

    const activeTx = transactions || [];
    activeTx.forEach(t => {
      if (!t.date) return;
      const match = isDateInFilter(t.date, filterPeriod || 'ALL');

      if (match && Number.parseFloat(String(t.amount)) > 0) {
        const catName = (t.category_id ? catLookup.get(t.category_id) : undefined) || t.category;
        if (catName) withData.add(catName);
      }
    });

    if (withData.size === 0) {
      categories.filter(c => c.type === 'expense').forEach(c => withData.add(c.name));
    }
    return withData;
  }, [transactions, categories, filterPeriod]);

  const displayChartData = useMemo(() => {
    if (chartViewType === 'sankey') return sankeyData;
    if (!analytics?.mainChartData) return null;
    const isSingleMonthView = isSingleUnitPeriod(filterPeriod);
    const showMonthly = !isSingleMonthView && chartGroupBy === 'monthly';
    const xLabels = analytics.mainChartData.labels;

    if (isBreakdown) {
      const activeCats = Array.isArray(dashboardCategory) ? dashboardCategory : [dashboardCategory];
      const catsToRender = activeCats.includes('ALL')
        ? categories.filter(c => c.type === 'expense' && categoriesWithData.has(c.name))
        : categories.filter(c => (activeCats.includes(c.name) || activeCats.includes(c.id)) && categoriesWithData.has(c.name));

      const datasets = catsToRender.map(catObj => {
        const catName = catObj.name;
        const catId = catObj.id;
        const catColor = catObj.color || tc('ink-muted');
        let data = showMonthly
          ? (analytics.sortedMonthsKeys || []).map(m => analytics.monthlyCatMap?.[catId]?.[m] || 0)
          : (analytics.datesInPeriod || []).map(d => analytics.dailyCatMap?.[catId]?.[d] || 0);

        return {
          type: chartViewType === 'line' ? 'line' : 'bar',
          label: catName,
          data,
          borderColor: catColor,
          backgroundColor: chartViewType === 'line' ? catColor + '33' : catColor,
          borderWidth: chartViewType === 'line' ? 2.5 : 1,
          tension: 0,
          pointRadius: chartViewType === 'line' ? 3 : 0,
          pointBackgroundColor: catColor,
          pointBorderWidth: 2,
          pointBorderColor: tc('line'),
          fill: false,
          borderRadius: 0,
          hidden: hiddenDatasets?.includes(catName),
        };
      });

      // The maps are already NEED / WANT filtered row by row; a category's own default says nothing about its rows.
      // With a filter on, only drop the categories it left empty.
      const isAllocFiltered = hideFixedExpenses || hideWantExpenses;
      return { labels: xLabels, datasets: isAllocFiltered ? datasets.filter(ds => ds.data.some(v => v !== 0)) : datasets };
    }

    const processedDatasets = analytics.mainChartData.datasets.map(ds =>
      applyPlanStyle(processStandardDataset(ds, { chartViewType, hiddenDatasets, dashboardCategory }), futureZone)
    );

    return { ...analytics.mainChartData, datasets: processedDatasets };
  }, [analytics, filterPeriod, chartGroupBy, chartViewType, isBreakdown, dashboardCategory, categories, categoriesWithData, hideFixedExpenses, hideWantExpenses, sankeyData, hiddenDatasets, futureZone]);

  const legendDatasets = useMemo(() => {
    if (!displayChartData?.datasets) return [];
    if (chartViewType === 'sankey') return [];
    return (displayChartData.datasets as PlannedSeries[]).filter(ds => {
      return ds.data?.some((v: number) => v > 0);
    });
  }, [displayChartData, chartViewType]);

  return {
    displayChartData,
    legendDatasets,
    categoriesWithData
  };
}
