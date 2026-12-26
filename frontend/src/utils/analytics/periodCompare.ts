// The period before this one, and the like-for-like comparison with it.
import { isCyclePeriod, stripCycle, cycleRange, shiftMonth, localTodayIso, matchCyclePreset, PAY_DAY_START } from '@/utils/payCycle';
import type { CashflowMap } from './types';

/** First day of a row/bucket key: the pay day in cycle mode, the 1st otherwise. */
export function unitStartOf(key: string, period: string): string {
  return isCyclePeriod(period) ? cycleRange(key).start : `${key}-01`;
}

export function calculatePeriodWindow(period: string, datesInPeriod: string[]) {
  let startPrev: string | null = null;
  let endPrev: string | null = null;
  let periodLabel = 'PoP';
  // โหมดรอบ: ตรรกะ shape เดิมใช้กับ period ที่ตัด "cycle:" ออก; รอบเดี่ยวเทียบรอบก่อนหน้า, ช่วงรอบตกไป PoP ด้านล่าง
  const isCycle = isCyclePeriod(period);
  const filterPeriod = stripCycle(period);

  if (filterPeriod === 'ALL' || !datesInPeriod || datesInPeriod.length === 0) {
    periodLabel = 'ALL';
  } else if (isCycle && /^\d{4}-\d{2}$/.test(filterPeriod)) {
    ({ start: startPrev, end: endPrev } = cycleRange(shiftMonth(filterPeriod, -1)));
    periodLabel = 'MoM';
  } else if (isCycle && matchCyclePreset(filterPeriod)) {
    // ปี / ครึ่งปี / ไตรมาสโหมดรอบ (เก็บเป็นช่วงรอบ): เทียบช่วงรอบเดียวกันก่อนหน้า รอบต่อรอบ เหมือนโหมดปฏิทิน
    const id = matchCyclePreset(filterPeriod)!.id;
    periodLabel = id === 'Y' ? 'YoY' : id.startsWith('H') ? 'HoH' : 'QoQ';
    const back = MONTHS_BACK[periodLabel];
    const [fromKey, toKey] = filterPeriod.split('_');
    startPrev = cycleRange(shiftMonth(fromKey, -back)).start;
    endPrev = cycleRange(shiftMonth(toKey, -back)).end;
  } else if (/^\d{4}-\d{2}$/.test(filterPeriod)) {
    // 1. Single Month: YYYY-MM -> MoM
    const [yStr, mStr] = filterPeriod.split('-');
    const y = Number.parseInt(yStr, 10);
    const m = Number.parseInt(mStr, 10);
    const prevDate = new Date(y, m - 2, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth();
    const lastDay = new Date(prevYear, prevMonth + 1, 0).getDate();
    startPrev = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-01`;
    endPrev = `${prevYear}-${String(prevMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
    periodLabel = 'MoM';
  } else if (/^(\d{4})-Q([1-4])$/.test(filterPeriod)) {
    // 2. Quarter: YYYY-Q1 .. YYYY-Q4 -> QoQ
    const qMatch = filterPeriod.match(/^(\d{4})-Q([1-4])$/);
    if (qMatch) {
      const y = Number.parseInt(qMatch[1], 10);
      const q = Number.parseInt(qMatch[2], 10);
      let prevY = y;
      let prevQ = q - 1;
      if (prevQ < 1) {
        prevY = y - 1;
        prevQ = 4;
      }
      const startMonth = (prevQ - 1) * 3;
      const endMonth = startMonth + 2;
      const lastDay = new Date(prevY, endMonth + 1, 0).getDate();
      startPrev = `${prevY}-${String(startMonth + 1).padStart(2, '0')}-01`;
      endPrev = `${prevY}-${String(endMonth + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      periodLabel = 'QoQ';
    }
  } else if (/^(\d{4})-H([1-2])$/.test(filterPeriod)) {
    // 3. Half-Year: YYYY-H1, YYYY-H2 -> HoH
    const hMatch = filterPeriod.match(/^(\d{4})-H([1-2])$/);
    if (hMatch) {
      const y = Number.parseInt(hMatch[1], 10);
      const h = Number.parseInt(hMatch[2], 10);
      let prevY = y;
      let prevH = h - 1;
      if (prevH < 1) {
        prevY = y - 1;
        prevH = 2;
      }
      if (prevH === 1) {
        startPrev = `${prevY}-01-01`;
        endPrev = `${prevY}-06-30`;
      } else {
        startPrev = `${prevY}-07-01`;
        endPrev = `${prevY}-12-31`;
      }
      periodLabel = 'HoH';
    }
  } else if (/^\d{4}$/.test(filterPeriod)) {
    // 4. Full Year: YYYY -> YoY
    const y = Number.parseInt(filterPeriod, 10);
    const prevY = y - 1;
    startPrev = `${prevY}-01-01`;
    endPrev = `${prevY}-12-31`;
    periodLabel = 'YoY';
  } else if (datesInPeriod.length > 0) {
    // 5. Custom Range or multi-month selection -> PoP
    const firstDate = new Date(datesInPeriod[0]);
    const lastDate = new Date(datesInPeriod[datesInPeriod.length - 1]);
    const durationMs = lastDate.getTime() - firstDate.getTime() + 86400000;
    const prevEnd = new Date(firstDate.getTime() - 86400000);
    const prevStart = new Date(prevEnd.getTime() - durationMs + 86400000);
    startPrev = prevStart.toISOString().split('T')[0];
    endPrev = prevEnd.toISOString().split('T')[0];
    periodLabel = 'PoP';
  }

  const isSingleMonthView = Boolean(filterPeriod.match(/^\d{4}-\d{2}$/));
  let todayStr = '';
  let isCurrentMonth = false;

  if (isSingleMonthView) {
    todayStr = localTodayIso();
    isCurrentMonth = datesInPeriod.includes(todayStr); // today inside this month / pay cycle
  }

  return {
    startPrev,
    endPrev,
    periodLabel,
    isSingleMonthView,
    todayStr,
    isCurrentMonth,
  };
}

export interface MonthSums { income: number; expense: number; txCount: number }

export interface PrevTotalsOut {
  income: number; expense: number; net: number; txCount: number;
  /** Like-for-like comparisons only: this period's sums over the months that are compared. */
  current?: { income: number; expense: number };
  /** The months of this period that are compared, when some had nothing to compare with. */
  months?: string[];
  /** `months` are pay-cycle keys. */
  cycle?: boolean;
}

const MONTHS_BACK: Record<string, number> = { QoQ: 3, HoH: 6, YoY: 12 };

/**
 * Quarter / half / year: compare only the months (pay cycles in cycle mode) that have started in this period AND had
 * rows in the period before. Otherwise a first year with half the months recorded reads as "↑ 72%".
 */
export function compareLikeForLike(
  periodLabel: string, prevTotals: PrevTotalsOut, prevByMonth: Record<string, MonthSums>,
  cashflowMap: CashflowMap, todayIso: string, period: string,
): PrevTotalsOut {
  const back = MONTHS_BACK[periodLabel];
  if (!back) return prevTotals;
  const started = Object.keys(cashflowMap).filter(k => unitStartOf(k, period) <= todayIso).sort();
  // before the first pay day there were no cycles: such a "cycle" holds spending but no salary (as budgetEnvelope)
  const firstKey = isCyclePeriod(period) ? PAY_DAY_START.slice(0, 7) : '';
  const matched = started.filter(k => shiftMonth(k, -back) >= firstKey && (prevByMonth[shiftMonth(k, -back)]?.txCount ?? 0) > 0);
  const out: PrevTotalsOut = { income: 0, expense: 0, net: 0, txCount: 0, current: { income: 0, expense: 0 } };
  for (const k of matched) {
    const p = prevByMonth[shiftMonth(k, -back)];
    out.income += p.income;
    out.expense += p.expense;
    out.txCount += p.txCount;
    out.current!.income += cashflowMap[k].income || 0;
    out.current!.expense += cashflowMap[k].totalExp || 0;
  }
  out.net = out.income - out.expense;
  if (matched.length < started.length) out.months = matched;
  if (isCyclePeriod(period)) out.cycle = true;
  return out;
}

