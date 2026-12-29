import { parseDateStrToObj } from '../../../utils/dateHelpers';
import { getCalendarHeatLevel } from '../../../utils/calendarHeat';
import { billCategoryIds } from '../../../utils/analytics/classify';
import type { CashflowGroup, Category } from '../../../types';
import type { CalendarDayData, CalendarUnit } from './calendarAggregates';

/**
 * What a usual Sunday … Saturday costs so far: the median, because one rent day would drag an average far off the
 * other weeks. null = no such day yet.
 */
export function typicalByWeekday(dates: string[], today: string, expOn: Record<string, number>): (number | null)[] {
  const byDay: number[][] = Array.from({ length: 7 }, () => []);
  for (const iso of dates) if (iso <= today) byDay[parseDateStrToObj(iso).getDay()].push(expOn[iso] ?? 0);
  return byDay.map(list => {
    if (!list.length) return null;
    list.sort((a, b) => a - b);
    const mid = list.length >> 1;
    return list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2;
  });
}

export interface SpendLevelRow { days: number; amount: number }

/** Days so far and what they add up to, per calendar heat level (index 0 = nothing spent … 4 = the top step). */
export function spendByLevel(dates: string[], today: string, expOn: Record<string, number>): SpendLevelRow[] {
  const rows: SpendLevelRow[] = Array.from({ length: 5 }, () => ({ days: 0, amount: 0 }));
  for (const iso of dates) {
    if (iso > today) continue;
    const exp = expOn[iso] ?? 0;
    const row = rows[getCalendarHeatLevel(exp)];
    row.days += 1;
    row.amount += exp;
  }
  return rows;
}

export interface HeavyDay {
  date: string;
  /** the day's spend without its bills: what the list is ranked by */
  amount: number;
  /** rent, utilities and subscriptions paid the same day */
  bills: number;
  /** biggest row that is not a bill, and how many more there are */
  main: { name: string; color: string | null | undefined };
  others: number;
}

/** The most expensive days so far, bills left out: rent day would otherwise fill the list every month. */
export function heaviestDays(
  units: CalendarUnit[], unitDays: Record<number, CalendarDayData>[], today: string,
  categories: Category[], cashflowGroups: CashflowGroup[], limit: number,
): HeavyDay[] {
  const billIds = billCategoryIds(categories, cashflowGroups);
  const days: HeavyDay[] = [];
  units.forEach((u, i) => {
    for (const iso of u.dates) {
      if (iso > today) continue;
      const day = unitDays[i][Number(iso.slice(8, 10))];
      // items are sorted largest first (aggregateUnits)
      const own = day.items.filter(t => t.group_type !== 'savings' && !(t._catObj && billIds.has(t._catObj.id)));
      const amount = own.reduce((s, t) => s + (Number(t.amount) || 0), 0);
      if (amount <= 0) continue;
      const [top] = own;
      days.push({
        date: iso, amount, bills: day.exp - amount,
        main: { name: top.description || top._catObj?.name || top.category || 'ไม่ระบุ', color: top._catObj?.color },
        others: own.length - 1,
      });
    }
  });
  return days.sort((a, b) => b.amount - a.amount).slice(0, limit);
}
