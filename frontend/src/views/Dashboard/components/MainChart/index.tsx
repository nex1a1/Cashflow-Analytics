// src/views/Dashboard/components/MainChart/index.tsx
import { useState, useRef, useEffect } from 'react';
import type { ChartData, ChartOptions, ChartType } from 'chart.js';
import { Chart } from 'react-chartjs-2';
import '@/utils/chartSetup';

import { useDashboardContext } from '../../context/DashboardContext';
import { useChartDataEngine } from '../../hooks/useChartDataEngine';
import { useChartOptions } from '../../hooks/useChartOptions';
import { useFutureZone } from '../../hooks/useFutureZone';
import { futureZonePlugin } from './futureZone';
import { spikeCapPlugin } from './spikeCap';
import { isSingleUnitPeriod } from '@/utils/payCycle';
import { MainChartHeader } from './MainChartHeader';
import { MainChartToolbar } from './MainChartToolbar';
import { MainChartLegend } from './MainChartLegend';
import { MainChartTextAlternative } from './MainChartTextAlternative';
import { getMainChartTitle } from './helpers';
import { SparklineGraph } from './SparklineGraph';

const CHART_PLUGINS = [futureZonePlugin, spikeCapPlugin];

export default function MainChart() {
  const {
    analytics, categories, filterPeriod, getFilterLabel,
    hideFixedExpenses, setHideFixedExpenses,
    hideWantExpenses, setHideWantExpenses,
    dashboardCategory, setDashboardCategory,
    chartGroupBy, setChartGroupBy, dailyChartAllowed,
    showSkeleton
  } = useDashboardContext();

  // UI State
  const [chartViewType, setChartViewType] = useState('bar');
  const [isBreakdown, setIsBreakdown] = useState(false);
  const [showCatMenu, setShowCatMenu] = useState(false);

  // Interactive Legend state
  const [hiddenDatasets, setHiddenDatasets] = useState<string[]>([]);

  // Reset interactive legend when main query inputs change to avoid state ghost paths
  useEffect(() => {
    setHiddenDatasets([]);
  }, [chartViewType, isBreakdown, dashboardCategory, filterPeriod]);

  // Fall back to bar chart if current view is 'multiples' but period is single unit (<= 1 month)
  useEffect(() => {
    if (isSingleUnitPeriod(filterPeriod) && chartViewType === 'multiples') {
      setChartViewType('bar');
    }
  }, [filterPeriod, chartViewType]);

  // Filter Menu Click-Outside Logic
  const filterMenuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!showCatMenu) return;
    const handleClick = (e: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) setShowCatMenu(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCatMenu(false);
    };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showCatMenu]);

  // The Logic Engines
  const { displayChartData, legendDatasets, categoriesWithData } = useChartDataEngine({
    chartViewType, isBreakdown, hiddenDatasets
  });
  const options = useChartOptions({ chartViewType, isBreakdown });
  const futureZone = useFutureZone(chartViewType);

  const card = 'rounded-none border shadow-xs transition-colors h-full flex flex-col bg-canvas border-line';
  const chartLabel = `${getMainChartTitle(chartViewType, analytics.mainChartType, isBreakdown)} ${getFilterLabel(filterPeriod)}`;

  return (
    <div className={`${card} min-h-0`}>
      <MainChartHeader
        chartViewType={chartViewType}
        setChartViewType={setChartViewType}
        chartGroupBy={chartGroupBy}
        setChartGroupBy={setChartGroupBy}
        setIsBreakdown={setIsBreakdown}
        filterPeriod={filterPeriod}
        mainChartType={analytics.mainChartType}
        isBreakdown={isBreakdown}
        dailyDisabled={dailyChartAllowed === false}
      >
        <MainChartToolbar
          chartViewType={chartViewType}
          showSkeleton={showSkeleton}
          isBreakdown={isBreakdown}
          setIsBreakdown={setIsBreakdown}
          hideFixedExpenses={hideFixedExpenses}
          setHideFixedExpenses={setHideFixedExpenses}
          hideWantExpenses={hideWantExpenses}
          setHideWantExpenses={setHideWantExpenses}
          showCatMenu={showCatMenu}
          setShowCatMenu={setShowCatMenu}
          filterMenuRef={filterMenuRef}
          dashboardCategory={dashboardCategory}
          setDashboardCategory={setDashboardCategory}
          categories={categories}
          categoriesWithData={categoriesWithData}
        />
      </MainChartHeader>

      <div className="p-4 flex flex-col flex-1 min-h-0 gap-2">
        <div className="relative w-full flex-1 min-h-[260px]">
          {showSkeleton ? (
            <div className="absolute inset-0 rounded-none animate-pulse bg-surface-elevated/40" />
          ) : chartViewType === 'multiples' ? (
            <SparklineGraph />
          ) : (
            // keyed per mode: a fresh canvas replays Chart.js's grow-in instead of morphing the old bars
            <div key={isBreakdown ? 'breakdown' : 'standard'} className="absolute inset-0 m-fade-in">
              <Chart
                type={'bar' as ChartType}
                data={displayChartData as ChartData}
                options={options as ChartOptions}
                plugins={CHART_PLUGINS}
                aria-label={chartLabel}
              />
              <MainChartTextAlternative caption={chartLabel} isSankey={false} data={displayChartData} />
            </div>
          )}
        </div>

        {chartViewType !== 'multiples' && <MainChartLegend
          key={isBreakdown ? 'breakdown' : 'standard'}
          legendDatasets={legendDatasets}
          hiddenDatasets={hiddenDatasets}
          setHiddenDatasets={setHiddenDatasets}
          isBreakdown={isBreakdown}
          dashboardCategory={dashboardCategory}
          setDashboardCategory={setDashboardCategory}
          categories={categories}
          categoriesWithData={categoriesWithData}
          hasPlan={Boolean(futureZone && futureZone.futureFrom < ((displayChartData as { labels?: string[] } | null)?.labels?.length ?? 0))}
        />}
      </div>
    </div>
  );
}

export * from './types';
