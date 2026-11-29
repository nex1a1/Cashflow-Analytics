import { DayType } from '../../../types';
import { parseDateStrToObj } from '../../../utils/dateHelpers';
import { resolveDefaultDayTypeId } from './calendarPeriodHelpers';

const toSatang = (baht: number) => Math.round(baht * 100) / 100;

export interface DayTypeSpend {
  id: string;
  label: string;
  color: string | null | undefined;
  /** days of this type that have already happened */
  days: number;
  /** Baht per day (frontend rows hold Baht), rounded to the satang */
  avg: number;
}

/**
 * Average expense per day for each day type, over the days up to and including today (days still to come
 * spend nothing yet and would pull every average down). `expByDate` is keyed by ISO date, so `dates` can span
 * several months or pay cycles. Types come back in the user's order; types with no past day are left out.
 */
export function averageSpendByDayType(
  dates: string[],
  today: string,
  expByDate: Record<string, number | undefined>,
  dayTypes: Record<string, string>,
  dayTypeConfig: DayType[],
): { byType: DayTypeSpend[]; overall: { days: number; avg: number } } {
  const sum: Record<string, number> = {};
  const count: Record<string, number> = {};
  let total = 0;
  let days = 0;
  for (const iso of dates) {
    if (iso > today) break;
    const dow = parseDateStrToObj(iso).getDay();
    const type = dayTypes[iso] || resolveDefaultDayTypeId(dayTypeConfig, dow === 0 || dow === 6) || '';
    const exp = expByDate[iso] ?? 0;
    sum[type] = (sum[type] ?? 0) + exp;
    count[type] = (count[type] ?? 0) + 1;
    total += exp;
    days += 1;
  }
  const byType = dayTypeConfig
    .filter(dt => count[dt.id])
    .map(dt => ({ id: dt.id, label: dt.label, color: dt.color, days: count[dt.id], avg: toSatang(sum[dt.id] / count[dt.id]) }));
  return { byType, overall: { days, avg: days ? toSatang(total / days) : 0 } };
}
