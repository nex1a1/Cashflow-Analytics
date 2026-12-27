import { useMemo } from 'react';
import {
  getComboChartOptions,
  getBarChartOptions,
  getLineChartOptions,
} from '@/utils/chartOptions';
import { formatBaht } from '@/utils/formatters';
import { useDashboardContext } from '../context/DashboardContext';
import { isSingleUnitPeriod } from '@/utils/payCycle';
import { planTickStyle } from '../components/MainChart/futureZone';
import { barTotals, resolveSpikeCap, spikeTagRoom } from '../components/MainChart/spikeCap';
import type { ChartSeries } from '../components/MainChart/types';
import type { SankeyFlow } from './useSankeyEngine';
import { useFutureZone } from './useFutureZone';

import { tc } from '@/constants/theme';
/** What the tooltip callbacks read from Chart.js' context */
interface SankeyTip { dataset?: { data?: SankeyFlow[] }; dataIndex: number; raw?: SankeyFlow }
interface TooltipColorContext { tooltipItems: { element?: { options?: { backgroundColor?: string } } }[] }
interface AxisTip { dataIndex: number; parsed: { y: number | null } }
type AxisChartOptions = ReturnType<typeof getComboChartOptions> | ReturnType<typeof getLineChartOptions>;

interface ChartOptionsProps {
  chartViewType: string;
  isBreakdown: boolean;
  isLogScale: boolean;
}

function formatAllocLine(label: string, amount: number, total: number, isCurrentFlow?: boolean): string {
  if (amount <= 0) return '';
  const pct = total > 0 ? ((amount / total) * 100).toFixed(1) : '0.0';
  const marker = isCurrentFlow ? ' ◄ (เส้นทางนี้)' : '';
  return `  ${label}: ${formatBaht(amount)} (${pct}%)${marker}`;
}

function buildSankeyAllocLines(item: SankeyFlow): string[] {
  const { need = 0, want = 0, savings = 0, total = item.flow } = item.allocBreakdown || ({} as Partial<NonNullable<SankeyFlow['allocBreakdown']>>);
  const allocCount = (need > 0 ? 1 : 0) + (want > 0 ? 1 : 0) + (savings > 0 ? 1 : 0);
  if (allocCount <= 1) return [];

  const lines = [
    '──────────────────────',
    `รวมทั้งหมวด: ${formatBaht(total)}`
  ];

  const needLine = formatAllocLine('NEED', need, total, item.from?.includes('NEED'));
  if (needLine) lines.push(needLine);

  const wantLine = formatAllocLine('WANT', want, total, item.from?.includes('WANT'));
  if (wantLine) lines.push(wantLine);

  const savLine = formatAllocLine('SAVE', savings, total, item.from?.includes('SAVE'));
  if (savLine) lines.push(savLine);

  return lines;
}

function formatSankeyTooltipLabel(c: SankeyTip): string[] {
  const item = c.dataset?.data?.[c.dataIndex];
  if (!item) return [];

  const lines = [`${formatBaht(item.flow)} (${item.percent || '-'})`];
  if (item.allocBreakdown) {
    lines.push(...buildSankeyAllocLines(item));
  }
  return lines;
}

function cleanSankeyNodeName(str: string): string {
  if (!str) return '';
  const lastOpen = str.lastIndexOf('(');
  return (lastOpen !== -1 && str.endsWith(')'))
    ? str.slice(0, lastOpen).trimEnd()
    : str;
}

function formatSankeyTooltipTitle(tooltipItems: SankeyTip[]): string {
  const item = tooltipItems[0]?.raw;
  if (!item) return '';
  return `${cleanSankeyNodeName(item.from)} → ${cleanSankeyNodeName(item.to)}`;
}

interface ResolveBaseChartOptionsParams {
  isBreakdown: boolean;
  chartViewType: string;
  mainChartType?: string;
  yType: 'logarithmic' | 'linear';
  autoSkip: boolean;
}

function resolveBaseChartOptions({ isBreakdown, chartViewType, mainChartType, yType, autoSkip }: ResolveBaseChartOptionsParams): AxisChartOptions {
  if (isBreakdown) {
    return chartViewType === 'line'
      ? getLineChartOptions(yType, autoSkip)
      : getBarChartOptions(yType, autoSkip);
  }
  if (chartViewType === 'line') {
    return getLineChartOptions(yType, autoSkip);
  }
  if (mainChartType === 'combo') {
    return getComboChartOptions(yType, autoSkip);
  }
  return getBarChartOptions(yType, autoSkip);
}

export function useChartOptions({ chartViewType, isBreakdown, isLogScale }: ChartOptionsProps) {
  const { analytics, filterPeriod } = useDashboardContext();
  const futureZone = useFutureZone(chartViewType);

  return useMemo(() => {
    if (!analytics) return {};
    
    // Check if the current period is a single month (e.g., "2024-03")
    // If it is, we don't want to skip days on the X-axis.
    // If it's a longer period (H1, Q1, YYYY, all), we enable autoSkip.
    const isSingleMonth = isSingleUnitPeriod(filterPeriod);
    const autoSkip = !isSingleMonth;

    if (chartViewType === 'sankey') {
      return {
        responsive: true, maintainAspectRatio: false, color: tc('ink-display'),
        // sankey's own mode also hits the node bars, which the tooltip below can't describe (empty box)
        interaction: { mode: 'nearest' as const, intersect: true },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: (ctx: TooltipColorContext) => {
              const item = ctx.tooltipItems[0];
              if (item?.element?.options?.backgroundColor) {
                return item.element.options.backgroundColor;
              }
              return tc('surface');
            },
            titleColor: () => tc('ink-display'),
            bodyColor: () => tc('gray-300'),
            borderColor: (ctx: TooltipColorContext) => {
              const item = ctx.tooltipItems[0];
              return item?.element?.options?.backgroundColor || (tc('line'));
            },
            borderWidth: 2,
            padding: 12,
            cornerRadius: 0,
            callbacks: {
              label: (c: SankeyTip) => formatSankeyTooltipLabel(c),
              title: (tooltipItems: SankeyTip[]) => formatSankeyTooltipTitle(tooltipItems),
              labelColor: (context: SankeyTip) => {
                const item = context.raw;
                const flowColor = item?.color || (tc('ink-muted'));
                return {
                  borderColor: flowColor,
                  backgroundColor: flowColor,
                  borderRadius: 0
                };
              }
            }
          }
        },
        layout: { padding: { top: 24, bottom: 10 } } // top: room for the total-cash label
      };
    }
    
    const yType = isLogScale ? 'logarithmic' : 'linear';
    const isStacked = isBreakdown && chartViewType === 'bar';
    const baseOptions = resolveBaseChartOptions({
      isBreakdown,
      chartViewType,
      mainChartType: analytics.mainChartType,
      yType,
      autoSkip
    });

    const planUnit = futureZone?.unit;
    // Bars only: a line keeps its shape, and the log scale already tames a spike.
    const spikeTotals = chartViewType === 'bar' && !isLogScale ? barTotals(analytics.mainChartData?.datasets, isStacked) : [];
    const cap = spikeTotals.length ? resolveSpikeCap(spikeTotals) : null;
    // the Cashflow line shares the axis: never cut it off along with a bar
    const lineMax = Math.max(0, ...((analytics.mainChartData?.datasets ?? []) as ChartSeries[]).filter(ds => ds.type === 'line').flatMap(ds => ds.data ?? []));
    const spikeCap = cap && lineMax <= cap ? cap : null;
    const basePad = (baseOptions as { layout?: { padding?: unknown } }).layout?.padding;
    return {
      ...baseOptions,
      // room above the plot for the tags of cut bars
      ...(spikeCap && {
        layout: { ...(baseOptions as { layout?: { padding?: unknown } }).layout, padding: { ...(typeof basePad === 'object' ? basePad : {}), top: spikeTagRoom(spikeTotals, spikeCap) } },
      }),
      scales: {
        ...baseOptions.scales,
        x: {
          ...baseOptions.scales?.x,
          stacked: isStacked,
          ticks: {
            ...baseOptions.scales?.x?.ticks,
            ...planTickStyle(futureZone),
            // few months: label every one so the current month is never skipped
            ...(planUnit === 'month' && (analytics.sortedMonthsKeys?.length ?? 0) <= 24 && { autoSkip: false }),
          },
        },
        y: { 
          ...baseOptions.scales?.y, 
          stacked: isStacked,
          ...(isLogScale && { min: 1 }),
          ...(spikeCap && { max: spikeCap }),
        },
      },
      plugins: {
        ...baseOptions.plugins,
        futureZone: { zone: futureZone },
        spikeCap: { cap: spikeCap, totals: spikeTotals, stacked: isStacked },
        tooltip: {
          ...baseOptions.plugins?.tooltip,
          mode: 'index', intersect: false,
          // Hide empty series, but keep a negative one (Cashflow in a deficit month).
          filter: (tooltipItem: { raw: unknown }) => Boolean(Number(tooltipItem.raw)),
          callbacks: {
            ...baseOptions.plugins?.tooltip?.callbacks,
            afterTitle: (items: AxisTip[]) => {
              if (!futureZone || !items.length) return '';
              if (items[0].dataIndex >= futureZone.futureFrom) return 'แผน · ยังไม่ถึง';
              return items[0].dataIndex === futureZone.currentIdx ? (planUnit === 'month' ? 'เดือนนี้' : 'วันนี้') : '';
            },
            footer: (tooltipItems: AxisTip[]) => {
              if (!isBreakdown || tooltipItems.length <= 1) return '';
              const sum = tooltipItems.reduce((acc, item) => acc + (item.parsed.y || 0), 0);
              return `รวม: ${formatBaht(sum)}`;
            }
          }
        },
      },
    };
  }, [isBreakdown, chartViewType, analytics?.mainChartType, analytics, isLogScale, filterPeriod, futureZone]);
}
