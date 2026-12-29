import { memo } from 'react';
import { useDashboardContext } from '../../context/DashboardContext';
import { stripCycle } from '@/utils/payCycle';
import { ToolbarAllocationSelector, ToolbarViewModes } from './MainChartToolbarControls';
import { MainChartToolbarProps } from './types';

export const MainChartToolbar = memo(({
  chartViewType, showSkeleton, isBreakdown, setIsBreakdown,
  hideFixedExpenses, setHideFixedExpenses,
  hideWantExpenses, setHideWantExpenses
}: MainChartToolbarProps) => {
  const { filterPeriod } = useDashboardContext();
  const isAll = stripCycle(filterPeriod) === 'ALL';

  return (
    <>
      {chartViewType === 'multiples' ? (
        <span
          className="text-[11px] text-ink-muted"
          title={`ล่าสุด = ยอดจริงของเดือน/รอบล่าสุด · % = ${isAll ? 'เทียบค่าเฉลี่ยรวม' : 'เทียบช่วงก่อนหน้า'} · เส้นประ = เดือน/รอบที่ยังไม่จบ`}
        >
          ตัวเลขหลัก = เฉลี่ยต่อเดือน/รอบ
        </span>
      ) : (
        <ToolbarViewModes showSkeleton={showSkeleton} isBreakdown={isBreakdown} setIsBreakdown={setIsBreakdown} />
      )}
      <ToolbarAllocationSelector
        showSkeleton={showSkeleton}
        hideFixedExpenses={hideFixedExpenses} setHideFixedExpenses={setHideFixedExpenses}
        hideWantExpenses={hideWantExpenses} setHideWantExpenses={setHideWantExpenses}
      />
    </>
  );
});
MainChartToolbar.displayName = 'MainChartToolbar';
