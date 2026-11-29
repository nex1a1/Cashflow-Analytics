import { generateDatesForPeriod } from '../../../utils/dateHelpers';
import { monthKeyOf } from '../../../utils/payCycle';
import { tc } from '@/constants/theme';
import type { Category, DayType } from '../../../types';
import type { CalendarTotals, CategoryAllocationAmount } from './calendarAggregates';
import { averageSpendByDayType } from './dayTypeSpend';

/**
 * The calendar months (or pay cycles, by the same `YYYY-MM` key) a period covers, oldest first. Ranges, years and
 * ALL are trimmed to the units that have rows, like every other period-wide view (generateDatesForPeriod).
 */
export function periodUnitKeys(period: string, rows: { date?: string | null }[]): string[] {
  const keys = new Set<string>();
  for (const iso of generateDatesForPeriod(period, rows)) keys.add(monthKeyOf(iso, period));
  return [...keys];
}

export interface UnitDayTypeRow {
  id: string;
  label: string;
  color: string | null | undefined;
  /** days of this type in the unit, future ones included */
  days: number;
  /** spend per day over the days so far; null when none of them has happened yet */
  avg: number | null;
}

export interface UnitCatRow { id: string; name: string; color: string; amount: number }

/** One month / pay cycle of the multi view, with what its card shows under the grid. */
export interface PeriodUnitView {
  /** `YYYY-MM`: the calendar month, or the pay cycle starting on the 25th of it */
  key: string;
  dates: string[];
  /** expense per ISO date (savings excluded, hidden categories left out); shared by every unit */
  expOn: Record<string, number>;
  /** day type id per ISO date; shared by every unit */
  typeOn: Record<string, string>;
  exp: number;
  inc: number;
  need: number;
  want: number;
  /** net invested: inside the leftover, not an expense */
  sav: number;
  dayTypes: UnitDayTypeRow[];
  /** biggest expense categories (NEED + WANT), largest first */
  topCats: UnitCatRow[];
  peak: { date: string; exp: number } | null;
}

const TOP_CATS = 5;

export function summarizeUnit(
  unit: { key: string; dates: string[] },
  totals: CalendarTotals,
  cats: Record<string, CategoryAllocationAmount>,
  expOn: Record<string, number>,
  typeOn: Record<string, string>,
  today: string,
  dayTypeConfig: DayType[],
  catById: Map<string, Category>,
): PeriodUnitView {
  const spend = averageSpendByDayType(unit.dates, today, expOn, typeOn, dayTypeConfig);
  const counts: Record<string, number> = {};
  let peak: PeriodUnitView['peak'] = null;
  for (const iso of unit.dates) {
    counts[typeOn[iso]] = (counts[typeOn[iso]] ?? 0) + 1;
    const exp = expOn[iso] ?? 0;
    if (exp > 0 && (!peak || exp > peak.exp)) peak = { date: iso, exp };
  }
  const dayTypes = dayTypeConfig.filter(dt => counts[dt.id]).map(dt => ({
    id: dt.id, label: dt.label, color: dt.color, days: counts[dt.id],
    avg: spend.byType.find(s => s.id === dt.id)?.avg ?? null,
  }));
  const topCats = Object.entries(cats)
    .map(([id, a]) => {
      const c = catById.get(id);
      return { id, name: c?.name || id || 'อื่นๆ', color: c?.color || tc('ink-body'), amount: a.need + a.want };
    })
    .filter(c => c.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, TOP_CATS);
  return {
    ...unit, expOn, typeOn,
    exp: totals.tExp, inc: totals.tInc, need: totals.tNeed, want: totals.tWant, sav: totals.tSav,
    dayTypes, topCats, peak,
  };
}

export type MultiGridMode = 'amount' | 'number' | 'dot';

/**
 * How many units fit per row and how much each day cell says. A few units keep the day's amount; more units drop to
 * the day number (amount on hover); past a year each year is one row of colour-only months.
 */
export function multiGridLayout(units: number): { cols: number; mode: MultiGridMode } {
  if (units <= 3) return { cols: Math.max(units, 2), mode: 'amount' };
  if (units <= 6) return { cols: 3, mode: 'number' };
  if (units <= 12) return { cols: 4, mode: 'number' };
  return { cols: 12, mode: 'dot' };
}
