import { describe, it, expect } from 'vitest';
import { periodUnitDates } from '@/utils/dateHelpers';
import { cat, grp, tx } from '../../__tests__/fixtures';
import { aggregateUnits, expenseByDate, makeCategoryFinder } from '../calendarAggregates';
import { heaviestDays, spendByLevel, typicalByWeekday } from '../stripInsights';

const GROUPS = [
  grp('g_rent', { name: 'ที่พักและค่าหอ', allocation_type: 'need' }),
  grp('g_sub', { name: 'บริการรายเดือน' }),
  grp('g_fun', { name: 'บันเทิง' }),
  grp('g_sav', { name: 'ลงทุน', type: 'savings', allocation_type: 'savings' }),
];
const CATS = [
  cat('c_rent', { name: 'ค่าเช่า/ค่าหอพัก', cashflowGroup: 'g_rent' }),
  cat('c_ai', { name: 'ซอฟต์แวร์ & AI', cashflowGroup: 'g_sub' }),
  cat('c_fun', { name: 'หนัง', cashflowGroup: 'g_fun', color: '#123456' }),
  cat('c_gold', { name: 'ทอง', type: 'savings', cashflowGroup: 'g_sav' }),
];
const units = [{ key: '2026-11', dates: periodUnitDates('2026-11', false) }];
const TODAY = '2026-11-20';
const build = (rows: ReturnType<typeof tx>[]) => {
  const { unitDays } = aggregateUnits(rows, units, '2026-11', makeCategoryFinder(CATS), GROUPS, new Set());
  return { unitDays, expOn: expenseByDate(units, unitDays) };
};

describe('typicalByWeekday', () => {
  it('is the median of the days so far, empty days included, Sunday first', () => {
    // Sundays 1, 8, 15 Nov (22 and 29 are ahead); Mondays 2, 9, 16
    const expOn = { '2026-11-01': 7000, '2026-11-08': 400, '2026-11-15': 300, '2026-11-22': 9999, '2026-11-02': 90 };
    const typical = typicalByWeekday(units[0].dates, TODAY, expOn);
    expect(typical[0]).toBe(400);
    expect(typical[1]).toBe(0);
    // an even count takes the middle of the two
    expect(typicalByWeekday(['2026-11-01', '2026-11-08'], TODAY, expOn)[0]).toBe(3700);
  });

  it('a weekday that has not come yet has none', () => {
    expect(typicalByWeekday(['2026-11-01', '2026-11-30'], TODAY, {})).toEqual([0, null, null, null, null, null, null]);
  });
});

describe('spendByLevel', () => {
  it('splits every day so far over the heat steps and adds up to the spend so far', () => {
    const rows = spendByLevel(units[0].dates, TODAY, { '2026-11-01': 299, '2026-11-02': 300, '2026-11-03': 1000, '2026-11-04': 3000, '2026-11-25': 5000 });
    expect(rows).toEqual([{ days: 16, amount: 0 }, { days: 1, amount: 299 }, { days: 1, amount: 300 }, { days: 1, amount: 1000 }, { days: 1, amount: 3000 }]);
  });
});

describe('heaviestDays', () => {
  it('ranks by spend without rent, subscriptions and investing; bills are reported on the side; plans are left out', () => {
    const { unitDays } = build([
      tx('rent', '2026-11-01', 6000, { category_id: 'c_rent' }),
      tx('snack', '2026-11-01', 50, { category_id: 'c_fun', description: 'ขนม' }),
      tx('ai', '2026-11-02', 750, { category_id: 'c_ai' }),
      tx('a', '2026-11-03', 200, { category_id: 'c_fun', description: 'ตั๋วหนัง' }),
      tx('b', '2026-11-03', 900, { category_id: 'c_fun', description: 'คอนเสิร์ต' }),
      tx('gold', '2026-11-04', 9000, { category_id: 'c_gold' }),
      tx('gone', '2026-11-05', 80, { category_id: 'deleted', description: 'หมวดหาย' }),
      tx('plan', '2026-11-25', 5000, { category_id: 'c_fun' }),
    ]);
    const days = heaviestDays(units, unitDays, TODAY, CATS, GROUPS, 6);
    expect(days.map(d => [d.date, d.amount, d.bills, d.main.name, d.others])).toEqual([
      ['2026-11-03', 1100, 0, 'คอนเสิร์ต', 1],
      ['2026-11-05', 80, 0, 'หมวดหาย', 0],
      ['2026-11-01', 50, 6000, 'ขนม', 0],
    ]);
    expect(heaviestDays(units, unitDays, TODAY, CATS, GROUPS, 1)).toHaveLength(1);
  });
});
