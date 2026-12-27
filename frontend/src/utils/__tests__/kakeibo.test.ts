import { describe, expect, it } from 'vitest';
import { findRentGroupId, fourSplit, goalResult, isReviewTime, lineTotals, rangeTrend, reflectionHints, safeToSpend, splitSmallLines, summarizeKakeibo, unitRange, unitTrend, fixedRuleAt } from '../kakeibo';

describe('kakeibo', () => {
  it('October 2026 starts on a Thursday: Thu–Sat, then full weeks, ending Sat 31', () => {
    const w = summarizeKakeibo([], '2026-10')!.weeks;
    expect(w.map((x) => `${x.start}..${x.end}`)).toEqual([
      '2026-10-01..2026-10-03', '2026-10-04..2026-10-10', '2026-10-11..2026-10-17', '2026-10-18..2026-10-24', '2026-10-25..2026-10-31',
    ]);
  });

  it('week items: expense per category, largest first', () => {
    const w = summarizeKakeibo([
      { date: '2026-10-01', amount: 50, group_type: 'expense', category_id: 'a', category: 'อาหาร' },
      { date: '2026-10-02', amount: 70, group_type: 'expense', allocation_type: 'need', category_id: 'a', category: 'อาหาร' },
      { date: '2026-10-03', amount: 200, group_type: 'expense', category_id: 'b', category: 'เกม' },
      { date: '2026-10-03', amount: 999, group_type: 'savings', category_id: 'c', category: 'ทอง' },
    ], '2026-10')!.weeks;
    expect(w[0].items).toEqual([{ categoryId: 'b', name: 'เกม', spent: 20_000 }, { categoryId: 'a', name: 'อาหาร', spent: 12_000 }]);
    expect(w[1].items).toEqual([]);
  });

  it('fixed costs count in the month totals but stay out of the weekly spend', () => {
    const s = summarizeKakeibo([
      { date: '2026-10-01', amount: 4500, group_type: 'expense', allocation_type: 'need', category_id: 'rent', category: 'ค่าหอ' },
      { date: '2026-10-02', amount: 100, group_type: 'expense', category_id: 'food', category: 'อาหาร' },
    ], '2026-10', { categoryIds: new Set(['rent']), itemKeys: new Set() })!;
    expect(s).toMatchObject({ fixed: 450_000, need: 450_000, expense: 460_000 });
    expect(s.weeks[0]).toMatchObject({ spent: 10_000, items: [{ categoryId: 'food', name: 'อาหาร', spent: 10_000 }] });
  });

  it('unitRange: calendar month, pay cycle, and nothing for ranges', () => {
    expect(unitRange('2026-02')).toEqual({ start: '2026-02-01', end: '2026-02-28' });
    expect(unitRange('cycle:2026-10')).toEqual({ start: '2026-10-25', end: '2026-11-24' });
    expect(unitRange('2026')).toBeNull();
  });

  it('sums the month, keeps investing out of expense, splits Sunday–Saturday weeks like the calendar', () => {
    const s = summarizeKakeibo([
      { date: '2026-09-01', amount: 30000, group_type: 'income' },
      { date: '2026-09-02', amount: 5000, group_type: 'expense', allocation_type: 'need' },
      { date: '2026-09-08', amount: 1000, group_type: 'expense', allocation_type: 'want' },
      { date: '2026-09-30', amount: 500, group_type: 'expense' }, // no allocation → WANT
      { date: '2026-09-10', amount: 3000, group_type: 'savings' },
      { date: '2026-09-11', amount: -1000, group_type: 'savings' }, // sell
      { date: '2026-10-01', amount: 999, group_type: 'expense' }, // outside
    ], '2026-09')!;
    expect(s).toMatchObject({ income: 3_000_000, goal: 600_000, need: 500_000, want: 150_000, invested: 200_000, expense: 650_000, left: 2_350_000});
    // 1 Sep 2026 is a Tuesday → first week is Tue–Sat
    expect(s.weeks.map((w) => [w.start, w.end, w.spent])).toEqual([
      ['2026-09-01', '2026-09-05', 500_000], ['2026-09-06', '2026-09-12', 100_000], ['2026-09-13', '2026-09-19', 0],
      ['2026-09-20', '2026-09-26', 0], ['2026-09-27', '2026-09-30', 50_000],
    ]);
  });
});

import { planLines } from '../kakeibo';

describe('planLines', () => {
  it('groups this period by section + category (row allocation decides NEED/WANT), largest first', () => {
    const p = planLines([
      { date: '2026-09-03', amount: 100, group_type: 'expense', allocation_type: 'need', category_id: 'food', category: 'อาหาร' },
      { date: '2026-09-04', amount: 20, group_type: 'expense', allocation_type: 'want', category_id: 'food', category: 'อาหาร' },
      { date: '2026-09-05', amount: 50, group_type: 'expense', category_id: 'fun', category: 'เที่ยว' },
      { date: '2026-09-01', amount: 30000, group_type: 'income', category_id: 'sal', category: 'เงินเดือน' },
      { date: '2026-08-03', amount: 999, group_type: 'expense', allocation_type: 'need', category_id: 'food', category: 'อาหาร' }, // last month
    ], '2026-09')!;
    expect(p.need).toEqual([{ key: 'need:food', name: 'อาหาร', actual: 10_000 }]);
    expect(p.want.map((l) => [l.key, l.actual])).toEqual([['want:fun', 5_000], ['want:food', 2_000]]);
    expect(p.income[0].actual).toBe(3_000_000);
    expect(p.fixed).toEqual([]);
  });

  it('a single item (category + description) can be Fix Cost while the rest of its category stays', () => {
    const rows = [
      { date: '2026-10-18', amount: 1000, group_type: 'expense', allocation_type: 'need', category_id: 'fam', category: 'ครอบครัว', description: ' ค่าไฟบ้านที่แพร่ ' },
      { date: '2026-10-18', amount: 5000, group_type: 'expense', allocation_type: 'need', category_id: 'fam', category: 'ครอบครัว', description: 'ค่าหินกรวด' },
    ];
    const rule = { categoryIds: new Set<string>(), itemKeys: new Set(['fam|ค่าไฟบ้านที่แพร่']) };
    const p = planLines(rows, '2026-10', rule)!;
    expect(p.fixed).toEqual([{ key: 'fixed:fam|ค่าไฟบ้านที่แพร่', name: 'ครอบครัว', detail: 'ค่าไฟบ้านที่แพร่', actual: 100_000 }]);
    expect(p.need).toEqual([{ key: 'need:fam', name: 'ครอบครัว', actual: 500_000 }]);
    expect(summarizeKakeibo(rows, '2026-10', rule)).toMatchObject({ fixed: 100_000, need: 600_000 });
  });

  it('an ended pick stops counting from its end date; earlier rows stay Fix Cost', () => {
    const rows = [
      { date: '2026-09-02', amount: 750, group_type: 'expense', allocation_type: 'need', category_id: 'ai', category: 'AI', description: 'gemini pro' },
      { date: '2026-11-02', amount: 750, group_type: 'expense', allocation_type: 'need', category_id: 'ai', category: 'AI', description: 'gemini pro' },
    ];
    const rule = { categoryIds: new Set<string>(), itemKeys: new Set(['ai|gemini pro']), until: new Map([['ai|gemini pro', '2026-10-25']]) };
    expect(summarizeKakeibo(rows, '2026-09', rule)).toMatchObject({ fixed: 75_000, need: 75_000 });
    expect(summarizeKakeibo(rows, '2026-11', rule)).toMatchObject({ fixed: 0, need: 75_000 });
  });

  it('fixed-cost categories get their own section and leave NEED', () => {
    const p = planLines([
      { date: '2026-09-01', amount: 4500, group_type: 'expense', allocation_type: 'need', category_id: 'rent', category: 'ค่าเช่า' },
      { date: '2026-09-02', amount: 100, group_type: 'expense', allocation_type: 'need', category_id: 'food', category: 'อาหาร' },
    ], '2026-09', { categoryIds: new Set(['rent']), itemKeys: new Set() })!;
    expect(p.fixed.map((l) => l.key)).toEqual(['fixed:rent']);
    expect(p.need.map((l) => l.key)).toEqual(['need:food']);
  });

  it('only NEED rows can be Fix Cost: a WANT row in a fixed category stays WANT', () => {
    const p = planLines([
      { date: '2026-09-01', amount: 750, group_type: 'expense', allocation_type: 'need', category_id: 'ai', category: 'AI' },
      { date: '2026-09-05', amount: 300, group_type: 'expense', allocation_type: 'want', category_id: 'ai', category: 'AI' },
    ], '2026-09', { categoryIds: new Set(['ai']), itemKeys: new Set() })!;
    expect(p.fixed.map((l) => [l.key, l.actual])).toEqual([['fixed:ai', 75_000]]);
    expect(p.want.map((l) => [l.key, l.actual])).toEqual([['want:ai', 30_000]]);
  });
});

describe('goalResult', () => {
  it('met / short / deficit, with the gap to the goal', () => {
    expect(goalResult(25_000, 5_000, 5_000)).toEqual({ verdict: 'met', pct: 20, diff: 0 });
    expect(goalResult(25_000, 6_000, 5_000)).toEqual({ verdict: 'met', pct: 24, diff: 1_000 });
    expect(goalResult(25_000, 2_900, 5_000)).toEqual({ verdict: 'short', pct: 12, diff: 2_100 });
    expect(goalResult(25_000, -300, 5_000)).toEqual({ verdict: 'deficit', pct: -1, diff: 300 });
  });
  it('compares the % rounded to 1 decimal, like the Dashboard grade', () => {
    // 19.96% -> 20.0% = met (not "short by ฿0.40"), the gap never goes negative
    expect(goalResult(100_000, 19_960, 20_000)).toEqual({ verdict: 'met', pct: 20, diff: 0 });
    // 19.94% -> 19.9% = still short
    expect(goalResult(100_000, 19_940, 20_000)).toEqual({ verdict: 'short', pct: 20, diff: 60 });
    // the reported case: 19.795% -> 19.8% < 20.0%
    expect(goalResult(2_506_420, 496_156, 501_284)).toMatchObject({ verdict: 'short', diff: 5_128 });
  });
  it('no income = nothing to compare', () => {
    expect(goalResult(0, 0, 0)).toBeNull();
  });
});

describe('planLines: planned part', () => {
  it('splits each line into done and planned around today (only when today is given)', () => {
    const rows = [
      { date: '2026-09-03', amount: 100, group_type: 'expense', allocation_type: 'want', category_id: 'fun', category: 'เที่ยว' },
      { date: '2026-09-20', amount: 40, group_type: 'expense', allocation_type: 'want', category_id: 'fun', category: 'เที่ยว' },
    ];
    expect(planLines(rows, '2026-09', undefined, '2026-09-10')!.want[0]).toMatchObject({ actual: 14_000, planned: 4_000 });
    expect(planLines(rows, '2026-09', undefined, '2026-09-30')!.want[0].planned).toBe(0);
    expect(planLines(rows, '2026-09')!.want[0].planned).toBeUndefined();
  });
});

describe('lineTotals / reflectionHints', () => {
  const r = (date: string, category_id: string, amount: number, allocation_type: string, group_type = 'expense') =>
    ({ date, category_id, category: category_id, amount, group_type, allocation_type });
  const sep = [r('2026-09-02', 'food', 1_000, 'need'), r('2026-09-03', 'game', 200, 'want'), r('2026-09-04', 'rent', 4_500, 'need')];
  const oct = [r('2026-10-02', 'food', 600, 'need'), r('2026-10-03', 'game', 900, 'want'), r('2026-10-04', 'book', 300, 'want'), r('2026-10-04', 'rent', 4_500, 'need')];
  const fixed = { categoryIds: new Set(['rent']), itemKeys: new Set<string>() };

  it('lineTotals: satang per planLines key, null when the period has no rows', () => {
    expect(lineTotals(planLines(sep, '2026-09', fixed))).toEqual(new Map([['fixed:rent', 450_000], ['need:food', 100_000], ['want:game', 20_000]]));
    expect(lineTotals(planLines([], '2026-08'))).toBeNull();
    expect(lineTotals(null)).toBeNull();
  });

  it('lists over-budget envelopes first, then WANT total and the biggest rise / fall (Fix Cost left out)', () => {
    const hints = reflectionHints(planLines(oct, '2026-10', fixed)!, lineTotals(planLines(sep, '2026-09', fixed)), [
      { name: 'จิปาถะ', over: 5_000, pct: 3 }, { name: 'ค่ากิน', over: 19_820, pct: 7 },
    ], 'เดือน');
    expect(hints).toEqual([
      'ค่ากิน เกินงบ ฿198.20 (7%)',
      'จิปาถะ เกินงบ ฿50.00 (3%)',
      'WANT รวมเพิ่มขึ้น ฿1,000.00 จากเดือนก่อน',
      'game เพิ่มขึ้นมากที่สุด ฿700.00 จากเดือนก่อน',
      'food ลดลงมากที่สุด ฿400.00 จากเดือนก่อน',
    ]);
  });

  it('NEED and WANT rows of one category count together; a category new this period says so; small changes are skipped', () => {
    const prev = lineTotals(planLines([r('2026-09-02', 'food', 1_000, 'need'), r('2026-09-03', 'food', 950, 'want')], '2026-09'));
    const now = planLines([r('2026-10-02', 'food', 1_500, 'need'), r('2026-10-03', 'food', 500, 'want'), r('2026-10-05', 'book', 300, 'want')], '2026-10')!;
    expect(reflectionHints(now, prev, [], 'รอบ')).toEqual(['WANT รวมลดลง ฿150.00 จากรอบก่อน', 'book ฿300.00 (รอบก่อนไม่มี)']);
  });

  it('without a previous period only the over-budget lines remain', () => {
    expect(reflectionHints(planLines(oct, '2026-10')!, null, [], 'เดือน')).toEqual([]);
  });
});

describe('unitTrend / splitSmallLines / plannedDate', () => {
  const r = (date: string, amount: number, group_type: string, allocation_type: string | null = null) => ({ date, amount, group_type, allocation_type, category_id: 'x', category: 'x' });

  it('unitTrend: oldest first, crosses the year, skips empty months', () => {
    const rows = [r('2025-11-03', 100, 'income'), r('2025-11-04', 30, 'expense', 'need'), r('2026-01-02', 200, 'income'), r('2026-01-05', 50, 'expense', 'want')];
    expect(unitTrend(rows, '2026-01', 4)).toEqual([
      { period: '2025-11', income: 10_000, need: 3_000, want: 0, left: 7_000 },
      { period: '2026-01', income: 20_000, need: 0, want: 5_000, left: 15_000 },
    ]);
    expect(unitTrend(rows, 'cycle:2026-01', 2).map((p) => p.period)).toEqual(['cycle:2025-12']); // 25 Dec – 24 Jan holds the January rows; cycle Jan (from 25 Jan) is empty
  });

  it('unitTrend: nothing for multi-month periods', () => expect(unitTrend([], '2026', 4)).toEqual([]));

  it('rangeTrend: one row per month inside the period, oldest first, investing kept apart from expense', () => {
    const rows = [
      r('2026-06-30', 999, 'income'), // before the range: ignored
      r('2026-07-01', 100, 'income'), r('2026-07-02', 30, 'expense', 'need'), r('2026-07-03', 10, 'savings'),
      r('2026-09-10', 200, 'income'), r('2026-09-11', 50, 'expense', 'want'), r('2026-09-12', 20, 'expense'), // no allocation = WANT
    ];
    expect(rangeTrend(rows, '2026-07_2026-09')).toEqual([
      { period: '2026-07', income: 10_000, need: 3_000, want: 0, left: 7_000, invested: 1_000 },
      { period: '2026-09', income: 20_000, need: 0, want: 7_000, left: 13_000, invested: 0 },
    ]);
    expect(rangeTrend(rows, 'ALL').map((p) => p.period)).toEqual(['2026-06', '2026-07', '2026-09']);
  });

  it('rangeTrend: cycle periods bucket by pay cycle and keep the cycle prefix', () => {
    const rows = [r('2026-07-24', 100, 'income'), r('2026-07-25', 200, 'income')];
    expect(rangeTrend(rows, 'cycle:2026-06_2026-07').map((p) => [p.period, p.income])).toEqual([['cycle:2026-06', 10_000], ['cycle:2026-07', 20_000]]);
  });

  it('findRentGroupId matches the housing group by name', () => {
    expect(findRentGroupId([{ id: 'a', name: 'ค่ากิน' }, { id: 'b', name: 'ค่าหอ/ที่พัก' }])).toBe('b');
    expect(findRentGroupId([{ id: 'a', name: 'ค่ากิน' }])).toBeUndefined();
  });

  it('splitSmallLines folds rows under the line only when there are enough of them', () => {
    const line = (key: string, actual: number) => ({ key, name: key, actual });
    const lines = [line('a', 50_000), line('b', 19_999), line('c', 10_000), line('d', 100)];
    expect(splitSmallLines(lines, 20_000).small.map((l) => l.key)).toEqual(['b', 'c', 'd']);
    expect(splitSmallLines(lines.slice(0, 3), 20_000)).toEqual({ main: lines.slice(0, 3), small: [] });
  });

  it('planLines: plannedDate is the first date still ahead', () => {
    const lines = planLines([r('2026-10-31', 10, 'expense', 'need'), r('2026-10-20', 10, 'expense', 'need'), r('2026-10-05', 10, 'expense', 'need')], '2026-10', undefined, '2026-10-10')!;
    expect(lines.need[0]).toMatchObject({ actual: 3_000, planned: 2_000, plannedDate: '2026-10-20' });
  });
});

describe('fixedRuleAt', () => {
  it('a bill taken out of Fix Cost this month is not reported as new', () => {
    const bill = (date: string) => ({ date, amount: 419, group_type: 'expense', allocation_type: 'need', category_id: 'net', category: 'Netflix' });
    const rule = { categoryIds: new Set(['net']), itemKeys: new Set<string>(), until: new Map([['net', '2026-10-01']]) };
    const rows = [bill('2026-09-05'), bill('2026-10-05')];
    const prev = lineTotals(planLines(rows, '2026-09', fixedRuleAt(rule, '2026-10-31')));
    expect(reflectionHints(planLines(rows, '2026-10', rule)!, prev, [], 'เดือน')).toEqual([]);
  });
});

describe('safeToSpend', () => {
  it('counts income already in, takes off planned spending and the 20% goal, and spreads the rest over the days left', () => {
    const rows = [
      { date: '2026-10-01', amount: 20_000, group_type: 'income' },
      { date: '2026-10-28', amount: 34_000, group_type: 'income' }, // still to come
      { date: '2026-10-02', amount: 5_000, group_type: 'expense', allocation_type: 'need' },
      { date: '2026-10-31', amount: 6_000, group_type: 'expense', allocation_type: 'need' }, // planned
    ];
    const today = '2026-10-22';
    const plan = summarizeKakeibo(rows, '2026-10')!;
    const actual = summarizeKakeibo(rows.filter((r) => r.date <= today), '2026-10')!;
    // 20,000 − 5,000 − 6,000 − 4,000 goal = 5,000 over 22–31 Oct
    expect(safeToSpend(plan, actual, today)).toEqual({ amount: 500_000, daysLeft: 10, perDay: 50_000 });
    // own goal ฿1,000 instead of 20% (฿4,000): ฿3,000 more to spend
    expect(safeToSpend(plan, actual, today, 100_000)).toMatchObject({ amount: 800_000, perDay: 80_000 });
  });
});

describe('fourSplit / isReviewTime', () => {
  it('the picked kind wins, the rest follow NEED/WANT, and the four add up to the expense of the range', () => {
    const r = (date: string, amount: number, category_id: string, allocation_type: string, group_type = 'expense') => ({ date, amount, category_id, allocation_type, group_type });
    const rows = [r('2026-10-01', 100, 'food', 'need'), r('2026-10-02', 50, 'food', 'want'), r('2026-10-03', 30, 'book', 'want'), r('2026-10-04', 20, 'doc', 'need'),
      r('2026-11-01', 999, 'food', 'need'), r('2026-10-05', 500, 'fund', 'savings', 'savings')];
    const { totals, byCategory } = fourSplit(rows, { start: '2026-10-01', end: '2026-10-31' }, { book: 'culture', doc: 'unexpected' });
    expect(totals).toEqual({ need: 10_000, want: 5_000, culture: 3_000, unexpected: 2_000 });
    expect(byCategory.get('food')).toBe(15_000);
  });
  it('review time runs from the last 5 days to 7 days after the end', () => {
    expect(['2026-10-26', '2026-10-27', '2026-11-07', '2026-11-08'].map((d) => isReviewTime('2026-10-31', d))).toEqual([false, true, true, false]);
  });
});
