import { useDashboardContext } from '../../context/DashboardContext';
import { monthKeyOf } from '@/utils/payCycle';
import useToday from '@/hooks/useToday';
import type { AllocationEvolutionData } from '@/utils/allocationEvolutionHelpers';
import { AllocationEvolutionChart } from '../ExpenseProportion/AllocationEvolutionChart';
import BudgetBurnup from '../BudgetBurnup';
import { Headline } from './Headline';
import { LimitsBoard } from './LimitsBoard';
import { DailyHabits as DailyHabitsPanel } from './DailyHabits';
import type { SummaryAnalytics } from './types';

/** Top of the page: what is left, from what, and whether it lasts (current month / cycle only). */
export default function SummaryCards() {
  const { analytics, showSkeleton, filterPeriod } = useDashboardContext();
  if (!analytics) return null;
  // keyed: a trial amount belongs to the period it was typed in
  return <Headline key={filterPeriod} analytics={analytics as SummaryAnalytics} showSkeleton={showSkeleton} />;
}

/** The percentage rules, beside the money flow. */
export function Limits() {
  const { analytics, cashflowGroups, showSkeleton } = useDashboardContext();
  if (!analytics) return null;
  return <LimitsBoard analytics={analytics as SummaryAnalytics} groups={cashflowGroups} showSkeleton={showSkeleton} />;
}

/** A row of its own: the budgets (one month / cycle) or the 50/30/20 trend (longer periods). Gone when there is neither. */
export function SpendingPlan() {
  const { analytics, filterPeriod } = useDashboardContext();
  const today = useToday();
  if (!analytics) return null;
  const evolution = analytics.allocationEvolution as AllocationEvolutionData | undefined;
  return (
    <div className="w-full flex flex-col overflow-hidden border border-line bg-canvas empty:hidden">
      {evolution?.eligible && evolution.hasData ? (
        <AllocationEvolutionChart months={evolution.months} currentKey={monthKeyOf(today, filterPeriod)} />
      ) : <BudgetBurnup />}
    </div>
  );
}

export function DailyHabits() {
  const { analytics, showSkeleton } = useDashboardContext();
  if (!analytics) return null;
  return <DailyHabitsPanel analytics={analytics as SummaryAnalytics} showSkeleton={showSkeleton} />;
}

export * from './types';
