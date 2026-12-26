// Pure dashboard aggregation: one pass over the transactions → every total, map and breakdown useAnalytics returns.
import type { TransactionDisplay, Category, CashflowGroup, DayType } from '@/types';
import { generateDatesForPeriod } from '@/utils/dateHelpers';
import { createCategoryMap, calculateDayTypeCounts } from '@/utils/analyticsHelpers';
import { calculateAllocationEvolution } from '@/utils/allocationEvolutionHelpers';
import { isCyclePeriod, monthKeyOf } from '@/utils/payCycle';
import type { AnalyticsSummary } from './types';
import { resolveCashflowGroups } from './classify';
import { createInitialAnalyticsState } from './state';
import { executeTransactionAggregation } from './accumulate';
import { findExpectedRows, calculateForecastingDetails } from './forecast';
import { buildSortedCategories, buildGroupBreakdown, buildAllocationBreakdown, calculateTopWantCategories, calculateTopSubscriptionServices } from './breakdowns';
import { elapsedDatesOf, sumOver, calculateHabitPulse, calculateWorkdayAndHolidayStats } from './dailyStats';
import { calculatePeriodWindow, compareLikeForLike } from './periodCompare';
import { applyBackendSummaryTotals, applyBackendMonthlyCashflow, calculateGlobalMaxThreshold, calculateSavingsMetrics, calculateFinancialPercentages, buildVitalTotals } from './totals';

export { calculateHabitPulse, elapsedDatesOf, SMALL_SPEND_MAX, type HabitPulse } from './dailyStats';
export { calculateGlobalMaxThreshold } from './totals';
export type { AnalyticsSummary } from './types';

export interface CoreAnalyticsInput {
  transactions: TransactionDisplay[];
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  filterPeriod: string;
  hideFixedExpenses: boolean;
  hideWantExpenses: boolean;
  dashboardCategory: string | string[];
  dayTypes?: Record<string, string>;
  dayTypeConfig?: DayType[];
  summaryData?: AnalyticsSummary | null;
}

/** Everything the dashboard derives from the loaded transactions (no chart data — see generateMainChartData). */
export function computeCoreAnalytics({
  transactions, categories, cashflowGroups, filterPeriod,
  hideFixedExpenses, hideWantExpenses, dashboardCategory,
  dayTypes, dayTypeConfig, summaryData,
}: CoreAnalyticsInput) {
  const catMapLookup = createCategoryMap(categories);
  // backend summary is grouped by calendar month — pay-cycle periods are aggregated client-side only.
  // A comma list ("2026-08,2026-10") has no date bounds, so the loader fetched the WHOLE database: its summary
  // is not the summary of the chosen months either.
  const useBackendTotals = Boolean(summaryData) && !isCyclePeriod(filterPeriod) && !filterPeriod.includes(',');
  const groupMeta = resolveCashflowGroups(cashflowGroups);

  const datesInPeriod = generateDatesForPeriod(filterPeriod, transactions);
  const windowMeta = calculatePeriodWindow(filterPeriod, datesInPeriod);
  const activeFilters = Array.isArray(dashboardCategory) ? dashboardCategory : [dashboardCategory];

  const state = createInitialAnalyticsState();

  executeTransactionAggregation(transactions, catMapLookup, windowMeta, {
    filterPeriod, cashflowGroups, groupMeta, hideFixedExpenses, hideWantExpenses, activeFilters,
  }, state);

  const { totals, cashflowMap, forecastRef, stateRef, uniqueMonthsSet } = state;
  const chartTotal = stateRef.chartTotal;
  state.prevTotals.net = state.prevTotals.income - state.prevTotals.expense;

  if (useBackendTotals && !windowMeta.isSingleMonthView) {
    applyBackendSummaryTotals(totals, summaryData);
  }

  const netCashflow = totals.income - totals.expense;
  const { numMonths, savingsRate } = calculateSavingsMetrics(totals, uniqueMonthsSet);

  const sortedCats = buildSortedCategories(state.catMapData, catMapLookup, chartTotal, categories, state.stateRef.catPlanMapData);

  const { sortedGroups } = buildGroupBreakdown(state.catMapData, catMapLookup, state.groupTotals, cashflowGroups, numMonths, chartTotal);
  const { sortedAllocation } = buildAllocationBreakdown(state.stateRef.allocPlanTotals, state.allocTotals, state.allocGroupsMap, totals, netCashflow);

  if (useBackendTotals && !windowMeta.isSingleMonthView) {
    applyBackendMonthlyCashflow(cashflowMap, summaryData);
  }

  const prevTotals = compareLikeForLike(windowMeta.periodLabel, state.prevTotals, state.prevByMonth, cashflowMap, stateRef.todayIso, filterPeriod);
  const vitals = buildVitalTotals(totals, state.planTotals, filterPeriod, datesInPeriod, stateRef.todayIso, state.dayIncomeMap);

  const sortedCashflow = Object.values(cashflowMap).sort((a, b) => a.monthStr.localeCompare(b.monthStr));
  const sortedMonthsKeys = sortedCashflow.map(c => c.monthStr);

  const globalMaxThreshold = calculateGlobalMaxThreshold(state.globalDailySum);
  const dayTypeCounts = calculateDayTypeCounts(datesInPeriod, dayTypes || {}, dayTypeConfig || []);
  // Per-day averages divide by the days that have happened: the current month on day 6 is 6 days of spending, not 30.
  const elapsedDates = elapsedDatesOf(datesInPeriod, stateRef.todayIso);
  const elapsedDays = Math.max(1, elapsedDates.length);
  const {
    adjustedDailyAvg,
    livingDailyAvg,
    adjustedFoodDailyAvg,
    foodWorkdayAvg,
    foodHolidayAvg,
    dailyWorkdayAvg,
    dailyHolidayAvg,
    maxFoodDayAmount,
  } = calculateWorkdayAndHolidayStats(elapsedDates, totals);

  const topWantCategories = calculateTopWantCategories(state.wantCatMapData, catMapLookup, totals.variable);
  const topSubscriptionServices = calculateTopSubscriptionServices(totals.subscriptionItems, catMapLookup);
  const pcts = calculateFinancialPercentages(totals);

  const expected = windowMeta.isCurrentMonth
    ? findExpectedRows(transactions, catMapLookup, { filterPeriod, cashflowGroups, groupMeta })
    : { fixed: 0, rent: 0, income: 0, fixedItems: [] };

  const {
    showForecasting,
    forecastingDetails,
    projectedExpense,
    safeToSpend,
    projectedSurplus,
  } = calculateForecastingDetails({
    isCurrentMonth: windowMeta.isCurrentMonth,
    datesInPeriod,
    totals,
    filterPeriod,
    forecastRef,
    expected,
    dailySumMap: state.globalDailySum,
    livingDailySum: state.globalLivingDailySum,
    livingGroupDailySum: state.globalLivingGroupDailySum,
  });

  const monthlyIncomeMap: Record<string, number> = {};
  Object.entries(cashflowMap).forEach(([m, data]) => {
    monthlyIncomeMap[m] = data.income || 0;
  });

  const periodMonths = Array.from(new Set(datesInPeriod.map(d => monthKeyOf(d, filterPeriod))));

  const allocationEvolution = calculateAllocationEvolution(
    state.monthlyAllocMap,
    filterPeriod,
    periodMonths,
    monthlyIncomeMap
  );

  return {
    catMapLookup, windowMeta, datesInPeriod, state, totals, prevTotals, vitals,
    netCashflow, savingsRate, numMonths, chartTotal,
    sortedCats, sortedGroups, sortedAllocation,
    sortedCashflow, sortedMonthsKeys, cashflowMap,
    globalMaxThreshold, dayTypeCounts,
    foodWorkdayAvg, foodHolidayAvg, dailyWorkdayAvg, dailyHolidayAvg, maxFoodDayAmount,
    topWantCategories, topSubscriptionServices, pcts,
    showForecasting, forecastingDetails, projectedExpense, safeToSpend, projectedSurplus,
    allocationEvolution,
    adjustedDailyAvg, livingDailyAvg, adjustedFoodDailyAvg, elapsedDays,
    notStarted: datesInPeriod.length > 0 && datesInPeriod[0] > stateRef.todayIso,
    billNeed: totals.bills.need, billWant: totals.bills.want,
    // Food dated after today (entered ahead): in the period total, not in the per-day average.
    foodAhead: elapsedDates.length === datesInPeriod.length
      ? 0
      : sumOver(totals.foodDailyMap, datesInPeriod.filter(d => d > stateRef.todayIso)),
    habitNeedSoFar: sumOver(totals.habitDaily.need, elapsedDates),
    habitWantSoFar: sumOver(totals.habitDaily.want, elapsedDates),
    habitPulse: calculateHabitPulse(totals.habitDaily, totals.smallDaily, datesInPeriod, stateRef.todayIso),
    useBackendTotals,
  };
}
