import { memo } from 'react';
import { useDashboardContext } from '../../context/DashboardContext';
import { stripCycle } from '@/utils/payCycle';
import { ToolbarViewModes } from './MainChartToolbarControls';
import { MainChartFilterMenu } from './MainChartCategoryFilter';
import { MainChartToolbarProps } from './types';

export const MainChartToolbar = memo(({
  chartViewType, showSkeleton, isBreakdown, setIsBreakdown,
  hideFixedExpenses, setHideFixedExpenses,
  hideWantExpenses, setHideWantExpenses,
  showCatMenu, setShowCatMenu, filterMenuRef,
  dashboardCategory, setDashboardCategory,
  categories, categoriesWithData
}: MainChartToolbarProps) => {
  const { filterPeriod } = useDashboardContext();
  const isAll = stripCycle(filterPeriod) === 'ALL';

  if (chartViewType === 'multiples') {
    return (
      <span
        className="text-[11px] text-ink-muted"
        title={`ล่าสุด = ยอดจริงของเดือน/รอบล่าสุด · % = ${isAll ? 'เทียบค่าเฉลี่ยรวม' : 'เทียบช่วงก่อนหน้า'} · เส้นประ = เดือน/รอบที่ยังไม่จบ`}
      >
        ตัวเลขหลัก = เฉลี่ยต่อเดือน/รอบ
      </span>
    );
  }

  return (
    <>
      <ToolbarViewModes showSkeleton={showSkeleton} isBreakdown={isBreakdown} setIsBreakdown={setIsBreakdown} />
        <MainChartFilterMenu
          showSkeleton={showSkeleton}
          showCatMenu={showCatMenu} setShowCatMenu={setShowCatMenu} filterMenuRef={filterMenuRef}
          dashboardCategory={dashboardCategory} setDashboardCategory={setDashboardCategory}
          categories={categories} categoriesWithData={categoriesWithData}
          hideFixedExpenses={hideFixedExpenses} setHideFixedExpenses={setHideFixedExpenses}
          hideWantExpenses={hideWantExpenses} setHideWantExpenses={setHideWantExpenses}
        />
    </>
  );
});
MainChartToolbar.displayName = 'MainChartToolbar';
