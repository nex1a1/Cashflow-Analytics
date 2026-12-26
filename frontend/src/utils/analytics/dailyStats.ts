// Per-day figures: averages, no-spend days and small spends.
import { parseDateStrToObj } from '@/utils/dateHelpers';
import type { Totals } from './state';

/** The dates of the period up to and including today; the whole period when it lies entirely in the future. */
export function elapsedDatesOf(datesInPeriod: string[], todayIso: string): string[] {
  const past = datesInPeriod.filter(d => d <= todayIso);
  return past.length > 0 ? past : datesInPeriod;
}

export const sumOver = (map: Record<string, number>, dates: string[]) => dates.reduce((s, d) => s + (map[d] || 0), 0);

/** A habit row at or under this (Baht, like every analytics amount) counts as a small spend. */
export const SMALL_SPEND_MAX = 100;

export interface HabitPulse {
  /** Days up to today with no habit spend (bills and rows entered ahead don't count). */
  noSpendDays: number;
  /** Longest run of consecutive no-spend days. */
  longestNoSpendRun: number;
  /** Days the counts above were taken over. */
  pastDays: number;
  smallCount: number;
  smallAmount: number;
  /** All habit spend over the same days: the base of the small-spend share. */
  habitTotal: number;
  /** The cheapest finished day (today only when it is the first day): a fallback when no day was spend-free. */
  lowestDay: { date: string; amount: number } | null;
}

/** No-spend days and small spends, over the period's days up to today only (none when it has not started). */
export function calculateHabitPulse(
  habitDaily: { need: Record<string, number>; want: Record<string, number> },
  smallDaily: Record<string, { count: number; amount: number }>,
  datesInPeriod: string[],
  todayIso: string,
): HabitPulse {
  const past = datesInPeriod.filter(d => d <= todayIso);
  let noSpendDays = 0, run = 0, longestNoSpendRun = 0, smallCount = 0, smallAmount = 0, habitTotal = 0;
  let lowestDay: HabitPulse['lowestDay'] = null;
  // Today is still running, so it competes for the lowest day only when no earlier day exists.
  const finished = past.length > 1 ? past.filter(d => d < todayIso) : past;
  past.forEach(d => {
    const spent = (habitDaily.need[d] || 0) + (habitDaily.want[d] || 0);
    habitTotal += spent;
    if (finished.includes(d) && (!lowestDay || spent < lowestDay.amount)) lowestDay = { date: d, amount: spent };
    if (spent <= 0) {
      noSpendDays++;
      run++;
      longestNoSpendRun = Math.max(longestNoSpendRun, run);
    } else {
      run = 0;
    }
    smallCount += smallDaily[d]?.count ?? 0;
    smallAmount += smallDaily[d]?.amount ?? 0;
  });
  return { noSpendDays, longestNoSpendRun, pastDays: past.length, smallCount, smallAmount, habitTotal, lowestDay };
}

/**
 * Per-day averages over the given dates only, summed from the per-date maps: rows entered ahead
 * (rent due on the 30th, a bill next week) must not be divided by the days that have passed.
 */
export function calculateWorkdayAndHolidayStats(dates: string[], totals: Totals) {
  let weekendDaysCount = 0;
  let weekday = 0, weekend = 0, foodWeekday = 0, foodWeekend = 0;
  let expense = 0, living = 0, food = 0;
  dates.forEach(d => {
    const dow = parseDateStrToObj(d).getDay();
    const day = totals.livingDailyMap[d] || 0;
    const dayFood = totals.foodDailyMap[d] || 0;
    expense += totals.expenseDailyMap[d] || 0;
    living += day;
    food += dayFood;
    if (dow === 0 || dow === 6) {
      weekendDaysCount++;
      weekend += day;
      foodWeekend += dayFood;
    } else {
      weekday += day;
      foodWeekday += dayFood;
    }
  });
  const days = Math.max(1, dates.length);
  const weekdayDaysCount = Math.max(1, dates.length - weekendDaysCount);
  const validWeekendDays = Math.max(1, weekendDaysCount);

  return {
    adjustedDailyAvg: expense / days,
    livingDailyAvg: living / days,
    adjustedFoodDailyAvg: food / days,
    foodWorkdayAvg: foodWeekday / weekdayDaysCount,
    foodHolidayAvg: foodWeekend / validWeekendDays,
    dailyWorkdayAvg: weekday / weekdayDaysCount,
    dailyHolidayAvg: weekend / validWeekendDays,
    maxFoodDayAmount: Object.keys(totals.foodDailyMap).length > 0
      ? Math.max(...Object.values(totals.foodDailyMap))
      : 0
  };
}

