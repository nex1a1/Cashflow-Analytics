// The empty maps and totals one aggregation pass fills in.
import { localTodayIso } from '@/utils/payCycle';
import type { CashflowMap } from './types';
import type { MonthSums, PrevTotalsOut } from './periodCompare';

export interface AllocGroupEntry {
  id: string;
  name?: string;
  icon?: string | null;
  color?: string | null;
  amount: number;
  relativePercentage?: string | number;
}

export interface SubscriptionItem {
  id: string;
  date: string;
  description: string;
  amount: number;
  categoryName?: string;
  categoryId: string;
}

export function createInitialAnalyticsState() {
  const totals = {
    income: 0, expense: 0, savings: 0,
    fixed: 0, variable: 0, food: 0, rent: 0,
    subscription: 0, subscriptionCount: 0,
    subscriptionSub: { software: 0, shopping: 0, streaming: 0, other: 0 },
    subscriptionItems: [] as SubscriptionItem[],
    rentSub: { rent: 0, electricity: 0, internet: 0, water: 0 },
    weekend: 0, weekday: 0,
    foodWeekend: 0, foodWeekday: 0, foodDailyMap: {} as Record<string, number>,
    // Per-date expense (all, and without rent): per-day averages sum only the days that have passed.
    expenseDailyMap: {} as Record<string, number>, livingDailyMap: {} as Record<string, number>,
    habitDaily: { need: {} as Record<string, number>, want: {} as Record<string, number> },
    // Habit rows of SMALL_SPEND_MAX or less, by date.
    smallDaily: {} as Record<string, { count: number; amount: number }>,
    dayOfWeekMap: { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 } as Record<number, number>
  };

  const allocTotals: Record<string, number> = { need: 0, want: 0, savings: 0 };
  const allocGroupsMap: Record<string, AllocGroupEntry[]> = { need: [], want: [], savings: [] };
  const groupTotals: Record<string, number> = {};
  const dayIncomeMap: Record<string, number> = {};
  const dayExpenseMap: Record<string, number> = {};
  const uniqueMonthsSet: Set<string> = new Set();
  const cashflowMap: CashflowMap = {};
  const catMapData: Record<string, number> = {};
  const wantCatMapData: Record<string, number> = {};
  const dailyAllMap: Record<string, number> = {};
  const monthlyAllMap: Record<string, number> = {};
  const dailyCatMap: Record<string, Record<string, number>> = {};
  const monthlyCatMap: Record<string, Record<string, number>> = {};
  /** Every row in the period per category, whatever the chart filters hide: adds up to cashflowMap's group totals. */
  const cashflowCatMap: Record<string, Record<string, number>> = {};
  const dailyAllocMap: Record<string, Record<string, number>> = { need: {}, want: {}, savings: {} };
  const monthlyAllocMap: Record<string, Record<string, number>> = { need: {}, want: {}, savings: {} };
  const globalDailySum: Record<string, number> = {};
  const globalLivingDailySum: Record<string, number> = {};
  const globalLivingGroupDailySum: Record<string, Record<string, number>> = {};
  const prevTotals: PrevTotalsOut = { income: 0, expense: 0, net: 0, txCount: 0 };
  const prevByMonth: Record<string, MonthSums> = {};
  const planTotals = { income: 0, expense: 0, savings: 0 };
  const forecastRef = { expenseUpToToday: 0, fixedUpToToday: 0, fixedTotal: 0 };

  const stateRef = {
    totals,
    allocTotals,
    allocGroupsMap,
    groupTotals,
    dailyAllMap,
    monthlyAllMap,
    catMapData,
    wantCatMapData,
    dailyCatMap,
    monthlyCatMap,
    dailyAllocMap,
    monthlyAllocMap,
    cashflowMap,
    categoryTotal: 0,
    todayIso: localTodayIso(),
    catPlanMapData: {} as Record<string, number>,
    allocPlanTotals: {} as Record<string, number>,
  };

  return {
    totals,
    allocTotals,
    allocGroupsMap,
    groupTotals,
    dayIncomeMap,
    dayExpenseMap,
    uniqueMonthsSet,
    cashflowMap,
    cashflowCatMap,
    catMapData,
    wantCatMapData,
    dailyAllMap,
    monthlyAllMap,
    dailyCatMap,
    monthlyCatMap,
    dailyAllocMap,
    monthlyAllocMap,
    globalDailySum,
    globalLivingDailySum,
    globalLivingGroupDailySum,
    prevTotals,
    prevByMonth,
    planTotals,
    forecastRef,
    stateRef
  };
}

export type AnalyticsState = ReturnType<typeof createInitialAnalyticsState>;
export type Totals = AnalyticsState['totals'];
export type StateRef = AnalyticsState['stateRef'];
