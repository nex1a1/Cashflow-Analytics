// End-of-month forecast: pace of daily habits, fixed bills, rows still expected.
import type { TransactionDisplay } from '@/types';
import { periodUnitDates } from '@/utils/dateHelpers';
import { findRecurring, unitKeyOf } from '@/utils/recurring';
import { BUDGET_RULES, WARN_AT } from '@/constants/budgetRules';
import { isCyclePeriod, stripCycle, shiftMonth, localTodayIso } from '@/utils/payCycle';
import { tc } from '@/constants/theme';
import type { CatLookup } from './types';
import { resolveTransactionContext, classifyTx, type AggregationOptions } from './classify';
import type { AnalyticsState, Totals } from './state';

/**
 * Forecast pace: a day above this share of the spending days of the 3 units before is "big", and only its usual part
 * carries over the remaining days. Percentile chosen by backtest on real months (day-5 error 67% → 21%).
 */
const USUAL_DAY_PERCENTILE = 0.9;
/** Fewer spending days than this say nothing about a usual day: every day then counts in full. */
const USUAL_DAY_MIN_HISTORY = 20;
const HISTORY_UNITS = 3;
/**
 * A group with spending on at least this share of the spending days of the units before is a daily habit (food, small
 * errands): its pace carries over the days left. Rarer groups (gadgets, hobbies, family) come in lumps that are not
 * multiplied: only what is spent and what is planned ahead counts. On real data food sits near 100%, errands near 40%,
 * lumpy groups under 10%.
 */
const HABIT_DAY_SHARE = 0.25;
/** One earlier month is a data point, not a range. */
const RANGE_MIN_UNITS = 2;

/** Rows that come every month (utils/recurring) but have none yet in the unit holding today: bills that fix the forecast, income that fixes the ceiling. */
export function findExpectedRows(transactions: TransactionDisplay[], catMapLookup: CatLookup, opts: Pick<AggregationOptions, 'filterPeriod' | 'cashflowGroups' | 'groupMeta'>) {
  const expected = { fixed: 0, rent: 0, income: 0, fixedItems: [] as { name: string; amount: number }[] };
  const today = localTodayIso();
  const cycle = isCyclePeriod(opts.filterPeriod);
  const lastUnit = shiftMonth(unitKeyOf(today, cycle), -1);
  for (const item of findRecurring(transactions, today, cycle)) {
    if (unitKeyOf(item.lastDate, cycle) !== lastUnit) continue; // skipped last month: it has stopped, not gone unlogged
    if (item.recordedOn) continue;
    const ctx = resolveTransactionContext({ category_id: item.categoryId, amount: item.amount } as TransactionDisplay, catMapLookup, opts.cashflowGroups, opts.groupMeta.fallbackExpId);
    const { isRent, isSubscription } = classifyTx(ctx, opts.groupMeta);
    if (ctx.isInc) {
      expected.income += item.amount;
    } else if (ctx.isExp && (isRent || isSubscription)) {
      expected.fixed += item.amount;
      if (isRent) expected.rent += item.amount;
      expected.fixedItems.push({ name: ctx.catObj.name || 'อื่นๆ', amount: item.amount });
    }
  }
  return expected;
}

/** The dates of each month / pay cycle before this one, nearest first. */
function earlierUnits(filterPeriod: string) {
  const key = stripCycle(filterPeriod);
  const cycle = isCyclePeriod(filterPeriod);
  return Array.from({ length: HISTORY_UNITS }, (_, i) => periodUnitDates(shiftMonth(key, -(i + 1)), cycle));
}

/** Per-day living spend after day `currentDay` of each earlier unit that had any living spend at all. */
function restOfUnitPaces(livingDailySum: Record<string, number>, filterPeriod: string, currentDay: number) {
  return earlierUnits(filterPeriod)
    .filter(dates => dates.some(d => (livingDailySum[d] || 0) > 0))
    .map(dates => dates.slice(currentDay))
    .filter(rest => rest.length > 0)
    .map(rest => rest.reduce((sum, d) => sum + (livingDailySum[d] || 0), 0) / rest.length);
}

/**
 * Daily spend of the groups that are daily habits, split from the lumpy rest. Without enough history every group counts
 * as a habit, so the forecast is the plain pace.
 */
function splitHabitSpend(livingDailySum: Record<string, number>, livingGroupDailySum: Record<string, Record<string, number>>, filterPeriod: string) {
  const spendingDays = earlierUnits(filterPeriod).flat().filter(d => (livingDailySum[d] || 0) > 0);
  const groupDays = Object.values(livingGroupDailySum);
  const isHabit = (days: Record<string, number>) =>
    spendingDays.length < USUAL_DAY_MIN_HISTORY || spendingDays.filter(d => (days[d] || 0) > 0).length / spendingDays.length >= HABIT_DAY_SHARE;
  const habit: Record<string, number> = {};
  const lumpy: Record<string, number> = {};
  for (const days of groupDays) {
    const into = isHabit(days) ? habit : lumpy;
    for (const [d, amt] of Object.entries(days)) into[d] = (into[d] || 0) + amt;
  }
  return { habit, lumpy };
}

/** The most a usual day costs, from the units before this one; Infinity without enough history. */
function usualDayLimit(livingDailySum: Record<string, number>, filterPeriod: string) {
  const spends = earlierUnits(filterPeriod)
    .flat()
    .map(d => livingDailySum[d] || 0)
    .filter(v => v > 0)
    .sort((a, b) => a - b);
  return spends.length < USUAL_DAY_MIN_HISTORY ? Infinity : spends[Math.floor(spends.length * USUAL_DAY_PERCENTILE)];
}

export function calculateForecastingDetails({
  isCurrentMonth,
  datesInPeriod,
  totals,
  filterPeriod,
  forecastRef,
  expected,
  dailySumMap,
  livingDailySum,
  livingGroupDailySum,
}: {
  isCurrentMonth: boolean;
  datesInPeriod: string[];
  totals: Totals;
  filterPeriod: string;
  forecastRef: AnalyticsState['forecastRef'];
  expected: ReturnType<typeof findExpectedRows>;
  dailySumMap: Record<string, number>;
  livingDailySum: Record<string, number>;
  livingGroupDailySum: Record<string, Record<string, number>>;
}) {
  if (!isCurrentMonth || datesInPeriod.length === 0) {
    return { showForecasting: false, forecastingDetails: null, projectedExpense: 0, safeToSpend: 0, projectedSurplus: 0 };
  }

  // day N = N-th day of the month / pay cycle (datesInPeriod is the full unit for single-month views)
  const lastDayOfMonth = datesInPeriod.length;
  const currentDay = Math.max(1, datesInPeriod.indexOf(localTodayIso()) + 1);
  const remainingDays = Math.max(0, lastDayOfMonth - currentDay); // 0 on the last day: today is already counted in the run rate
  const monthProgressPct = (currentDay / lastDayOfMonth) * 100;

  const income = totals.income + expected.income;
  const fixedCommitment = forecastRef.fixedTotal + expected.fixed;
  const dailyLivingUpToToday = Math.max(0, forecastRef.expenseUpToToday - forecastRef.fixedUpToToday);

  // Pace carried over the remaining days: only daily-habit groups, and only the usual part of each of their days. Lumpy
  // groups and what a big day spent above a usual day are counted once (they were spent) but never multiplied by the
  // days left, however late in the month they came.
  const { habit, lumpy } = splitHabitSpend(livingDailySum, livingGroupDailySum, filterPeriod);
  const limit = usualDayLimit(habit, filterPeriod);
  const habitUsual = (d: string) => Math.min(habit[d] || 0, limit);
  const spentDays = datesInPeriod.slice(0, currentDay);
  const daysAhead = datesInPeriod.slice(currentDay);
  const dailyLivingRunRate = spentDays.reduce((sum, d) => sum + habitUsual(d), 0) / currentDay;
  const oneOffExcluded = Math.max(0, dailyLivingUpToToday - dailyLivingRunRate * currentDay);
  // Rows planned ahead: the usual part of a habit day is already in the pace; the rest (a bill, a trip, a lumpy group) is added once.
  const plannedBigAhead = daysAhead.reduce((sum, d) => sum + (habit[d] || 0) - habitUsual(d) + (lumpy[d] || 0), 0);
  const projectedLivingRemaining = dailyLivingRunRate * remainingDays + plannedBigAhead;

  // Real per-day cumulative spend (day 1 -> today), sourced from actual transactions rather
  // than an interpolated shape — the trajectory chart plots what actually happened.
  const actualDailySeries: number[] = [];
  let runningSpend = 0;
  for (const iso of datesInPeriod.slice(0, currentDay)) {
    runningSpend += (dailySumMap && dailySumMap[iso]) || 0;
    actualDailySeries.push(runningSpend);
  }
  const projectedExpense = fixedCommitment + dailyLivingUpToToday + projectedLivingRemaining;
  const projectedSurplus = income - projectedExpense;
  const projectedSurplusPct = income > 0 ? (projectedSurplus / income) * 100 : 0;

  const committedExpense = fixedCommitment + dailyLivingUpToToday + plannedBigAhead;
  const remainingBudget = income - committedExpense;
  const daysToBudget = Math.max(1, remainingDays); // never divide by 0
  const safeToSpend = remainingBudget > 0 ? remainingBudget / daysToBudget : 0;

  // Warn before the deficit: at this pace, does the month still end with the leftover target (BUDGET_RULES, same as the grade)?
  // ("rate > safe-to-spend" is the same condition as "projected deficit", so it could never warn early.)
  const target = BUDGET_RULES.surplus.min;
  const targetExpense = income - (income * target) / 100;
  const targetShortfall = Math.max(0, projectedExpense - targetExpense);
  const safeToSpendForTarget = Math.max(0, targetExpense - committedExpense) / daysToBudget;
  let paceStatus = { code: 'ON_TRACK', label: 'คุมงบได้ดี', color: tc('income'), bg: 'bg-emerald-950/30' };
  if (projectedSurplus < 0) {
    paceStatus = { code: 'CRITICAL', label: 'เกินงบประมาณ', color: tc('danger'), bg: 'bg-danger/10' };
  } else if (projectedSurplusPct < target) {
    paceStatus = { code: 'OVER_PACING', label: 'ใช้เร็วเกินแผน', color: tc('warn'), bg: 'bg-amber-950/30' };
  } else if (projectedSurplusPct < target / WARN_AT) {
    paceStatus = { code: 'MODERATE', label: 'ใกล้เพดาน', color: tc('info'), bg: 'bg-blue-950/30' };
  }

  let eomStatus = { code: 'EXCELLENT', label: 'เหลือเงินมาก', color: tc('income'), bg: 'bg-emerald-950/40', border: 'border-emerald-500' };
  if (projectedSurplus < 0) {
    eomStatus = { code: 'DEFICIT', label: 'เสี่ยงติดลบ', color: tc('danger'), bg: 'bg-danger/10', border: 'border-danger' };
  } else if (projectedSurplusPct < target) {
    eomStatus = { code: 'TIGHT', label: 'เหลือน้อย', color: tc('warn'), bg: 'bg-amber-950/40', border: 'border-amber-500' };
  } else if (projectedSurplusPct < target / WARN_AT) {
    eomStatus = { code: 'STABLE', label: 'พอดีตัว', color: tc('info'), bg: 'bg-blue-950/40', border: 'border-blue-500' };
  }

  const paces = [dailyLivingRunRate, ...restOfUnitPaces(livingDailySum, filterPeriod, currentDay)];
  const projectedRange = remainingDays > 0 && paces.length > RANGE_MIN_UNITS
    ? { low: committedExpense + Math.min(...paces) * remainingDays, high: committedExpense + Math.max(...paces) * remainingDays }
    : null;

  const maxAllowedExpense = income;
  const requiredReduction = projectedExpense > income ? projectedExpense - income : 0;
  const requiredDailyReduction = dailyLivingRunRate > safeToSpend ? dailyLivingRunRate - safeToSpend : 0;

  const forecastingDetails = {
    spentSoFar: forecastRef.expenseUpToToday,
    currentDay,
    lastDayOfMonth,
    remainingDays,
    monthProgressPct: Number(monthProgressPct.toFixed(1)),
    variableUpToToday: dailyLivingUpToToday,
    variableRunRate: dailyLivingRunRate,
    projectedVariableRemaining: projectedLivingRemaining,
    fixedTotal: fixedCommitment,
    projectedExpense,
    projectedSurplus,
    projectedSurplusPct: Number(projectedSurplusPct.toFixed(1)),
    safeToSpend,
    actualDailyVariableAvg: dailyLivingRunRate,
    maxAllowedExpense,
    requiredReduction,
    requiredDailyReduction,
    actualDailySeries,
    paceStatus,
    eomStatus,
    pendingFixed: expected.fixed,
    pendingFixedItems: expected.fixedItems,
    estimatedIncome: expected.income,
    oneOffExcluded,
    plannedAhead: plannedBigAhead,
    targetExpense,
    targetShortfall,
    safeToSpendForTarget,
    projectedRange,
  };

  return {
    showForecasting: true, forecastingDetails, projectedExpense, safeToSpend, projectedSurplus,
  };
}

