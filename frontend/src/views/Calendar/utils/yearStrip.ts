import { parseDateStrToObj } from '../../../utils/dateHelpers';

interface StripUnit { key: string; dates: string[] }

export interface StripWeek {
  /** Sunday → Saturday; null = a day outside the units */
  days: (string | null)[];
  /** the month / cycle that starts in this week: its name goes above the column */
  startsUnit: string | null;
}

/** The units' days as Sunday-first week columns, oldest first. Weeks between picked months that are not next to each other are left out. */
export function stripWeeks(units: StripUnit[]): StripWeek[] {
  const weeks: StripWeek[] = [];
  let last = '';
  for (const unit of units) {
    for (const iso of unit.dates) {
      const dow = parseDateStrToObj(iso).getDay();
      const isNextDay = last !== '' && Date.parse(iso) - Date.parse(last) === 86_400_000;
      if (!weeks.length || dow === 0 || !isNextDay) weeks.push({ days: Array(7).fill(null), startsUnit: null });
      const week = weeks[weeks.length - 1];
      week.days[dow] = iso;
      if (iso === unit.dates[0]) week.startsUnit = unit.key;
      last = iso;
    }
  }
  return weeks;
}

/** One strip up to a year of units; past that one per year, like GitHub. */
export function stripBlocks<T extends StripUnit>(units: T[]): { year: string | null; units: T[] }[] {
  if (units.length <= 12) return [{ year: null, units }];
  return [...new Set(units.map(u => u.key.slice(0, 4)))]
    .map(year => ({ year, units: units.filter(u => u.key.startsWith(year)) }));
}
