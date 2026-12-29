// src/views/Dashboard/components/MainChart/MainChartHeader.tsx
import { memo } from 'react';
import { Layers, TrendingUp, BarChart, LayoutGrid } from 'lucide-react';
import { isSingleUnitPeriod } from '@/utils/payCycle';
import { getMainChartTitle } from './helpers';
import { PanelTitle, SEG_GROUP, segBtn } from '@/components/shared/panelParts';
import {
  ChartGroupBySwitcherProps,
  ViewTypeSwitcherProps,
  SankeyControlsProps,
  MainChartHeaderProps,
} from './types';

const VIEWS = [['bar', 'แท่ง', BarChart], ['multiples', 'Sparkline', LayoutGrid]] as const;
const GROUP_BY = [['monthly', 'รายเดือน'], ['daily', 'รายวัน']] as const;

export const ChartGroupBySwitcher = memo(({ chartGroupBy, setChartGroupBy }: ChartGroupBySwitcherProps) => (
  <div className={SEG_GROUP}>
    {GROUP_BY.map(([id, label]) => (
      <button key={id} onClick={() => setChartGroupBy(id)} className={segBtn(chartGroupBy === id)}>{label}</button>
    ))}
  </div>
));
ChartGroupBySwitcher.displayName = 'ChartGroupBySwitcher';

export const ViewTypeSwitcher = memo(({ chartViewType, setChartViewType, setIsBreakdown }: ViewTypeSwitcherProps) => (
  <div role="group" aria-label="ชนิดกราฟ" className={`items-center ${SEG_GROUP}`}>
    {VIEWS.map(([id, label, Icon]) => (
      <button
        key={id}
        type="button"
        onClick={() => { setChartViewType(id); if (id === 'multiples') setIsBreakdown(false); }}
        aria-pressed={chartViewType === id}
        className={`flex items-center gap-1.5 ${segBtn(chartViewType === id)}`}
      >
        <Icon className="w-3.5 h-3.5" /> {label}
      </button>
    ))}
  </div>
));
ViewTypeSwitcher.displayName = 'ViewTypeSwitcher';

export const SankeyControls = memo(({ sankeyMode, setSankeyMode, showSkeleton }: SankeyControlsProps) => (
  <div className={SEG_GROUP}>
    <button
      disabled={showSkeleton}
      onClick={() => setSankeyMode(sankeyMode === 'allocation' ? 'standard' : 'allocation')}
      className={`flex items-center gap-1.5 disabled:opacity-40 ${segBtn(sankeyMode === 'allocation', 'bg-accent text-on-accent shadow-xs')}`}
      title="โหมดจัดสรร: แยกแสดงตาม Need (จำเป็น) / Want (ตามใจ) / Save (เงินออม)"
    >
      <Layers className="w-3 h-3" />
      {sankeyMode === 'allocation' ? 'ตามการจัดสรร' : 'แสดง Need/Want/Save'}
    </button>
  </div>
));
SankeyControls.displayName = 'SankeyControls';

export const MainChartHeader = memo(({
  chartViewType, setChartViewType,
  chartGroupBy, setChartGroupBy,
  setIsBreakdown, filterPeriod,
  mainChartType, isBreakdown, dailyDisabled, children
}: MainChartHeaderProps) => {
  const isSingleMonth = isSingleUnitPeriod(filterPeriod);
  const showGroupBy = chartViewType !== 'multiples' && !isSingleMonth && !dailyDisabled; // a period too long for daily has nothing to switch between
  const title = getMainChartTitle(chartViewType, mainChartType, isBreakdown);
  const TitleIcon = chartViewType === 'multiples' ? LayoutGrid : TrendingUp;

  return (
    <div className="px-4 py-1 min-h-[42px] border-b flex items-center justify-between bg-surface/80 border-line flex-wrap relative z-20 w-full gap-3">
      <div className="flex items-center gap-2">
        <PanelTitle icon={TitleIcon} title={title} titleKey={title} titleClassName="m-in" />
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {showGroupBy && <ChartGroupBySwitcher chartGroupBy={chartGroupBy} setChartGroupBy={setChartGroupBy} />}
        {children}
        {/* one month has a single point per category: no Sparkline, so nothing to switch */}
        {!isSingleMonth && <ViewTypeSwitcher chartViewType={chartViewType} setChartViewType={setChartViewType} setIsBreakdown={setIsBreakdown} />}
      </div>
    </div>
  );
});
MainChartHeader.displayName = 'MainChartHeader';
