import React, { memo, useId, useState } from 'react';
import { StrategicRentCard } from './StrategicRentCard';
import { StrategicSubscriptionCard } from './StrategicSubscriptionCard';
import { StrategicLifestyleCard } from './StrategicLifestyleCard';
import { StrategicFoodCard } from './StrategicFoodCard';
import { StrategicDailyExpenseCard } from './StrategicDailyExpenseCard';
import { StrategicVictoryCard } from './StrategicVictoryCard';
import { SummaryForecasting } from '../Forecasting/SummaryForecasting';
import { gradeBudget, NEUTRAL_PILL, PILL } from '../helpers';
import { AnalysisTabHeader, AnalysisTabItem } from '@/components/shared/AnalysisTabHeader';
import type { SummaryAnalytics } from '../types';

export const ANALYSIS_TABS = [
  { id: 'strategic', label: 'ภาพรวมการใช้จ่าย' },
  { id: 'forecast', label: 'พยากรณ์สิ้นเดือน' },
] as const;

export type AnalysisTabId = typeof ANALYSIS_TABS[number]['id'];

interface SummaryStrategicProps {
  analytics: SummaryAnalytics;
  showSkeleton?: boolean;
}

/** Thin caption above a row of cards. */
const RowCaption = ({ children }: { children: React.ReactNode }) => (
  <div className="px-3 py-1 bg-surface border-y border-line flex items-center gap-1.5 shrink-0">
    <span className="w-[3px] h-2.5 bg-neutral-600 shrink-0" aria-hidden="true" />
    <span className="text-[11px] font-semibold text-ink-muted">{children}</span>
  </div>
);

export const SummaryStrategic = memo(({ analytics, showSkeleton }: SummaryStrategicProps) => {
  const [activeTab, setActiveTab] = useState<AnalysisTabId>('strategic');
  const tabsId = useId();
  const panelProps = (id: AnalysisTabId) => ({
    role: 'tabpanel' as const,
    id: `${tabsId}-panel-${id}`,
    'aria-labelledby': `${tabsId}-tab-${id}`,
  });

  const {
    totalIncome, totalSavings, netCashflow, savingsRate, showForecasting,
    dailyAvg, livingDailyAvg, foodPercentage, foodTotal, foodDailyAvg, foodAhead, foodPctOfIncome,
    foodWorkdayAvg, foodHolidayAvg, dailyWorkdayAvg, dailyHolidayAvg, maxFoodDayAmount,
    wantTotal, needTotal, topWantCategories, billNeed, billWant, habitNeedSoFar, habitWantSoFar, habitPulse,
    rentPercentage, rentTotal, rentSub, datesInPeriod, elapsedDays, notStarted,
    subscriptionTotal, subscriptionPctOfIncome, subscriptionPercentage,
    subscriptionCount, topSubscriptionServices
  } = analytics;

  // Every per-day figure divides by the days that have passed (the whole period once it is over).
  const days = Math.max(1, elapsedDays ?? datesInPeriod?.length ?? 1);
  const hasIncome = totalIncome > 0;

  // "Left per day" mixes two clocks. Income, investing and the monthly bills (rent, subscriptions) land once
  // and pay for the whole period, so they spread over every day of it; habit spending (the rest of NEED, all
  // of WANT) runs day by day, so it averages over the days that have passed. Dividing a salary by 5 elapsed
  // days would claim five times the real daily pay.
  const periodDays = Math.max(1, datesInPeriod?.length ?? days);
  // Habit spend counts only rows up to today: rows entered ahead have not been spent yet.
  const dailyIncome = totalIncome / periodDays;
  const needParts = { bills: (billNeed ?? 0) / periodDays, spent: (habitNeedSoFar ?? needTotal) / days };
  const wantParts = { bills: (billWant ?? 0) / periodDays, spent: (habitWantSoFar ?? wantTotal) / days };
  const dailyNeed = needParts.bills + needParts.spent;
  const dailyWant = wantParts.bills + wantParts.spent;

  const rentPercentageNum = Number.parseFloat(String(rentPercentage)) || 0;
  const lifestyleRatio    = hasIncome ? (wantTotal / totalIncome) * 100 : 0;

  // The dashboard's only grade — thresholds come from BUDGET_RULES, the same ones the cards colour by.
  const { breaches, grade } = gradeBudget({
    rentPct: rentPercentageNum,
    subscriptionPct: Number.parseFloat(String(hasIncome ? subscriptionPctOfIncome : subscriptionPercentage)) || 0,
    hasIncome,
    lifestylePct: lifestyleRatio,
    foodPctOfExpense: Number.parseFloat(String(foodPercentage)) || 0,
    surplusPct: savingsRate,
    netCashflow,
  });
  // Shown on every tab: it is the verdict for the period, not a detail of the overview.
  const gradePill = !showSkeleton && (notStarted ? (
    <span className="pr-2 text-[11px]">
      <span className={`${PILL} px-2 ${NEUTRAL_PILL}`} title="ให้เกรดเมื่อช่วงนี้เริ่มแล้ว">ยังไม่เริ่ม · ตัวเลขจากแผน</span>
    </span>
  ) : (
    <span className="flex items-center gap-2 pr-2 text-[11px] text-ink-muted">
      {breaches.length > 0 && <span className="hidden md:inline">เกินเกณฑ์ [ {breaches.join(' · ')} ]</span>}
      <span
        className={`${PILL} px-2 font-bold ${grade.cls}`}
        title={breaches.length ? `เกินเกณฑ์ ${breaches.length} ด้าน` : 'ทุกด้านอยู่ในเกณฑ์'}
      >
        เกรด {grade.g} · {grade.label}
      </span>
    </span>
  ));

  const tabItems: AnalysisTabItem<AnalysisTabId>[] = [
    { id: 'strategic', label: 'ภาพรวมการใช้จ่าย' },
    {
      id: 'forecast',
      label: 'พยากรณ์สิ้นเดือน',
      disabled: !showForecasting,
      title: !showForecasting ? 'ต้องเลือกเดือนปัจจุบันเท่านั้น (เพื่อคำนวณวันคงเหลือในเดือน)' : undefined,
    },
  ];
  const isTabAvailable = tabItems.some(t => t.id === activeTab && !t.disabled);
  const effectiveTab: AnalysisTabId = isTabAvailable ? activeTab : 'strategic';

  return (
    <div className="flex flex-col h-full">
      <AnalysisTabHeader activeTab={effectiveTab} tabs={tabItems} onChange={setActiveTab} aside={gradePill} idBase={tabsId} label="มุมมองสรุปรายจ่าย" />

      {/* Only the open tab is mounted, so hidden charts cost nothing; the panel's minimum height
          (PANEL_FRAME in SummaryCards) keeps a tab switch from moving the page. */}
      <div className="flex-1 flex flex-col">
        {effectiveTab === 'strategic' && (
          <div className="flex-1 flex flex-col" {...panelProps('strategic')}>
            <RowCaption>สัดส่วนเทียบเกณฑ์งบ</RowCaption>
            <div className="grid grid-cols-1 md:grid-cols-3 auto-rows-fr gap-px bg-line flex-1">
              <StrategicRentCard
                rentPercentageNum={rentPercentageNum}
                rentTotal={rentTotal}
                rentSub={rentSub}
                hasIncome={hasIncome}
                showSkeleton={showSkeleton}
              />
              <StrategicSubscriptionCard
                subscriptionTotal={subscriptionTotal}
                subscriptionPctOfIncome={subscriptionPctOfIncome}
                subscriptionPercentage={subscriptionPercentage}
                subscriptionCount={subscriptionCount}
                topSubscriptionServices={topSubscriptionServices}
                totalIncome={totalIncome}
                showSkeleton={showSkeleton}
              />
              <StrategicLifestyleCard
                lifestyleRatio={lifestyleRatio}
                wantTotal={wantTotal}
                topWantCategories={topWantCategories}
                hasIncome={hasIncome}
                showSkeleton={showSkeleton}
              />
            </div>

            <RowCaption>ค่าอาหารและจังหวะรายวัน</RowCaption>
            <div className="grid grid-cols-1 md:grid-cols-2 auto-rows-fr gap-px bg-line flex-1">
              <StrategicFoodCard
                foodDailyAvg={foodDailyAvg}
                foodAhead={foodAhead}
                foodDays={days}
                showAvgMath={days < periodDays}
                foodTotal={foodTotal}
                foodPercentage={foodPercentage}
                foodPctOfIncome={foodPctOfIncome}
                foodWorkdayAvg={foodWorkdayAvg}
                foodHolidayAvg={foodHolidayAvg}
                maxFoodDayAmount={maxFoodDayAmount}
                showSkeleton={showSkeleton}
              />
              <StrategicDailyExpenseCard
                dailyAvg={dailyAvg}
                livingDailyAvg={livingDailyAvg}
                hasRent={rentTotal > 0}
                dailyWorkdayAvg={dailyWorkdayAvg}
                dailyHolidayAvg={dailyHolidayAvg}
                elapsedDays={days}
                notStarted={notStarted}
                showSkeleton={showSkeleton}
              />
            </div>

            {/* Verdict: the bottom-line answer, given distinct full-width weight instead of co-equal card treatment */}
            <StrategicVictoryCard
              dailyLeft={dailyIncome - dailyNeed - dailyWant}
              elapsedDays={days}
              notStarted={notStarted}
              periodDays={periodDays}
              dailyIncome={dailyIncome}
              dailySavings={totalSavings / periodDays}
              habitPulse={habitPulse}
              showSkeleton={showSkeleton}
            />
          </div>
        )}

        {showForecasting && effectiveTab === 'forecast' && (
          <div className="flex-1" {...panelProps('forecast')}>
            <SummaryForecasting analytics={analytics} showSkeleton={showSkeleton} />
          </div>
        )}
      </div>
    </div>
  );
});

SummaryStrategic.displayName = 'SummaryStrategic';
