import React, { memo, useId, useRef, useState } from 'react';
import { StrategicRentCard } from './StrategicRentCard';
import { StrategicSubscriptionCard } from './StrategicSubscriptionCard';
import { StrategicLifestyleCard } from './StrategicLifestyleCard';
import { StrategicFoodCard } from './StrategicFoodCard';
import { StrategicDailyExpenseCard } from './StrategicDailyExpenseCard';
import { StrategicVictoryCard } from './StrategicVictoryCard';
import { SummaryForecasting } from '../Forecasting/SummaryForecasting';
import { gradeBudget, NEUTRAL_PILL, PILL } from '../helpers';
import { DisabledHint } from '../../panelParts';
import type { SummaryAnalytics } from '../types';

export const ANALYSIS_TABS = [
  { id: 'strategic', label: 'ภาพรวมการใช้จ่าย' },
  { id: 'forecast', label: 'พยากรณ์สิ้นเดือน' },
] as const;

export type AnalysisTabId = typeof ANALYSIS_TABS[number]['id'];

export interface AnalysisTabItem<T extends string = AnalysisTabId> {
  id: T;
  label: string;
  disabled?: boolean;
  title?: string;
}

/** แถบสลับโหมดแบบเดียวกับ SummaryCards — ใช้ซ้ำได้กับ id อื่น (เช่นหน้าพอร์ต) */
export const AnalysisTabHeader = <T extends string = AnalysisTabId>({
  activeTab,
  tabs,
  onChange,
  aside,
  label = 'สลับมุมมอง',
  idBase
}: {
  activeTab: T;
  tabs: readonly AnalysisTabItem<T>[];
  onChange: (id: T) => void;
  aside?: React.ReactNode;
  label?: string;
  /** ส่งมาเมื่อผู้เรียกมี tabpanel เอง: panel ใช้ `${idBase}-panel-${id}` และ aria-labelledby `${idBase}-tab-${id}` */
  idBase?: string;
}) => {
  const uid = useId();
  const base = idBase ?? uid;
  const listRef = useRef<HTMLDivElement>(null);

  // Roving tabindex: Tab เข้าแท็บที่เลือกอยู่ แล้วใช้ ← → Home End เลื่อนโฟกัส (รวมแท็บที่ใช้ไม่ได้ เพื่ออ่านเหตุผลได้) Enter/Space เพื่อเลือก
  const tabStopId = tabs.some(t => t.id === activeTab && !t.disabled)
    ? activeTab
    : (tabs.find(t => !t.disabled) ?? tabs[0])?.id;

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const els = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : (i + dir + els.length) % els.length;
    els[next].focus();
  };

  return (
    <div className="flex items-center justify-between px-2 border-b border-line bg-surface/80">
      <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex items-center gap-0.5">
        <div className="w-[3px] h-3 bg-accent shrink-0 mr-1.5" aria-hidden="true" />
        {tabs.map(tab => {
          const isDisabled = Boolean(tab.disabled);
          const isActive = activeTab === tab.id && !isDisabled;
          const reasonId = isDisabled && tab.title ? `${base}-reason-${tab.id}` : undefined;
          return (
            <div key={tab.id} className="relative group/hint flex items-center">
              <button
                type="button"
                role="tab"
                id={`${base}-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={idBase && !isDisabled ? `${idBase}-panel-${tab.id}` : undefined}
                aria-disabled={isDisabled}
                aria-describedby={reasonId}
                tabIndex={tab.id === tabStopId ? 0 : -1}
                onClick={() => !isDisabled && onChange(tab.id)}
                className={`px-3 py-1.5 text-[11px] font-semibold border-b-2 -mb-px transition-none focus:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white ${
                  isDisabled
                    ? 'cursor-not-allowed text-ink-muted border-b-transparent'
                    : isActive
                    ? 'text-neutral-100 border-b-accent-ink'
                    : 'text-ink-body border-b-transparent hover:text-ink-display'
                }`}
              >
                {tab.label}
              </button>
              {reasonId && <DisabledHint id={reasonId} text={tab.title!} align="left" />}
            </div>
          );
        })}
      </div>
      {aside}
    </div>
  );
};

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

  const tabItems: AnalysisTabItem[] = [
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
