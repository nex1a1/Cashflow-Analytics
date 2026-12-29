import { describe, it, expect, afterEach, vi } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import useAnalytics from '../useAnalytics';

const run = (props: Parameters<typeof useAnalytics>[0]) => {
  let out!: ReturnType<typeof useAnalytics>;
  const Probe = () => { out = useAnalytics(props); return null; };
  renderToString(React.createElement(Probe));
  return out;
};

const groups: any[] = [
  { id: 'g_inc', name: 'เงินเดือน', type: 'income', allocation_type: null, order_index: 1 },
  { id: 'g_food', name: 'ค่ากิน', type: 'expense', allocation_type: 'need', order_index: 2 },
  { id: 'g_rent', name: 'ค่าหอ/ที่พัก', type: 'expense', allocation_type: 'need', order_index: 3 },
  { id: 'g_sub', name: 'บริการรายเดือน', type: 'expense', allocation_type: 'want', order_index: 4 },
  { id: 'g_fun', name: 'บันเทิง', type: 'expense', allocation_type: 'want', order_index: 5 },
  { id: 'g_sav', name: 'ลงทุน/ออม', type: 'savings', allocation_type: 'savings', order_index: 6 },
];
const cats: any[] = [
  { id: 'c_inc', name: 'เงินเดือน', type: 'income', cashflowGroup: 'g_inc' },
  { id: 'c_food', name: 'ข้าว', type: 'expense', cashflowGroup: 'g_food', icon: 'utensils' },
  { id: 'c_rent', name: 'ค่าเช่า/ค่าหอพัก', type: 'expense', cashflowGroup: 'g_rent' },
  { id: 'c_elec', name: 'ค่าไฟ', type: 'expense', cashflowGroup: 'g_rent' },
  { id: 'c_net', name: 'ค่าเน็ต', type: 'expense', cashflowGroup: 'g_rent' },
  { id: 'c_water', name: 'ค่าน้ำ', type: 'expense', cashflowGroup: 'g_rent' },
  { id: 'c_soft', name: 'ซอฟต์แวร์ & AI', type: 'expense', cashflowGroup: 'g_sub' },
  { id: 'c_shop', name: 'สมาชิกช้อปปิ้ง', type: 'expense', cashflowGroup: 'g_sub' },
  { id: 'c_stream', name: 'ความบันเทิง & สตรีมมิ่ง', type: 'expense', cashflowGroup: 'g_sub' },
  { id: 'c_misc_sub', name: 'อื่นๆ', type: 'expense', cashflowGroup: 'g_sub', icon: 'star' },
  { id: 'c_movie', name: 'หนัง', type: 'expense', cashflowGroup: 'g_fun', icon: 'film' },
  { id: 'c_game', name: 'เกม', type: 'expense', cashflowGroup: 'g_fun' },
  { id: 'c_bar', name: 'บาร์', type: 'expense', cashflowGroup: 'g_fun' },
  { id: 'c_book', name: 'หนังสือ', type: 'expense', cashflowGroup: 'g_fun' },
  { id: 'c_toy', name: 'ของเล่น', type: 'expense', cashflowGroup: 'g_fun' },
  { id: 'c_sav', name: 'กองทุน', type: 'savings', cashflowGroup: 'g_sav' },
];
const tx = (id: string, date: string, category_id: string, amount: number, over: any = {}) =>
  ({ id, date, category_id, category: '', description: '', amount, allocation_type: null, ...over }) as any;
const month = (rows: any[], extra: Partial<Parameters<typeof useAnalytics>[0]> = {}) =>
  run({ transactions: rows, categories: cats, cashflowGroups: groups, filterPeriod: '2026-09', ...extra });

afterEach(() => vi.useRealTimers());

describe('subscriptions', () => {
  const rows = [
    tx('s1', '2026-09-01', 'c_soft', 700, { description: 'ChatGPT Plus' }),
    tx('s2', '2026-09-02', 'c_soft', 300, { description: 'Claude' }),
    tx('s3', '2026-09-03', 'c_shop', 99, { description: 'Shopee VIP' }),
    tx('s4', '2026-09-04', 'c_stream', 419, { description: 'Netflix' }),
    tx('s5', '2026-09-05', 'c_stream', 169, { description: 'Netflix' }),
    tx('s6', '2026-09-06', 'c_misc_sub', 50, { description: '' }),
    tx('i', '2026-09-25', 'c_inc', 10000),
  ];

  it('totals, count and the split by kind', () => {
    const a = month(rows);
    expect(a.subscriptionTotal).toBe(1737);
    expect(a.subscriptionCount).toBe(6);
    expect(a.subscriptionSub).toEqual({ software: 1000, shopping: 99, streaming: 588, other: 50 });
    expect(a.subscriptionPercentage).toBe('100.0');
    expect(a.subscriptionPctOfIncome).toBe('17.4');
  });

  it('top services: grouped by description, summed, top 4 by amount, icon by keyword or category', () => {
    const a = month(rows);
    expect(a.topSubscriptionServices.map((s: any) => [s.name, s.amount, s.count])).toEqual([
      ['ChatGPT Plus', 700, 1], ['Netflix', 588, 2], ['Claude', 300, 1], ['Shopee VIP', 99, 1],
    ]);
    const icon = (n: string) => a.topSubscriptionServices.find((s: any) => s.name === n)!.icon;
    expect(icon('ChatGPT Plus')).toBe('bot');
    expect(icon('Netflix')).toBe('popcorn');
    expect(icon('Shopee VIP')).toBe('shopping-bag');
  });

  it('a row without a description is named after its category and uses its icon', () => {
    const a = month([tx('x', '2026-09-06', 'c_misc_sub', 50)]);
    expect(a.topSubscriptionServices[0]).toMatchObject({ name: 'อื่นๆ', icon: 'star', count: 1 });
  });

  it('an unknown service gets the repeat icon', () => {
    const a = month([tx('x', '2026-09-06', 'c_soft', 50, { description: 'Notion' })]);
    expect(a.topSubscriptionServices[0].icon).toBe('repeat');
  });

  it('a subscription category name counts even outside a subscription group', () => {
    const a = month([tx('x', '2026-09-06', 'c_x', 80)], {
      categories: [...cats, { id: 'c_x', name: 'สตรีมมิ่งเพลง', type: 'expense', cashflowGroup: 'g_fun' }],
    });
    expect(a.subscriptionTotal).toBe(80);
    expect(a.subscriptionSub.streaming).toBe(80);
  });

  it('a plain entertainment subscription counts as streaming', () => {
    const a = month([tx('x', '2026-09-06', 'c_x', 80)], {
      categories: [...cats, { id: 'c_x', name: 'บันเทิงรายเดือน', type: 'expense', cashflowGroup: 'g_sub' }],
    });
    expect(a.subscriptionSub.streaming).toBe(80);
  });

  it('no income: % of income is 0', () => {
    const a = month([tx('x', '2026-09-06', 'c_soft', 50)]);
    expect(a.subscriptionPctOfIncome).toBe(0);
  });
});

describe('rent and food', () => {
  it('rent splits into rent / electricity / internet / water', () => {
    const a = month([
      tx('1', '2026-09-01', 'c_rent', 4500), tx('2', '2026-09-01', 'c_elec', 600),
      tx('3', '2026-09-01', 'c_net', 400), tx('4', '2026-09-01', 'c_water', 100),
      tx('i', '2026-09-25', 'c_inc', 20000),
    ]);
    expect(a.rentTotal).toBe(5600);
    expect(a.rentSub).toEqual({ rent: 4500, electricity: 600, internet: 400, water: 100 });
    expect(a.rentPercentage).toBe('28.0');
  });

  it('food: total, % of spending and of income, workday vs holiday averages, busiest day', () => {
    const a = month([
      tx('1', '2026-09-07', 'c_food', 100), tx('2', '2026-09-07', 'c_food', 50), // Monday
      tx('3', '2026-09-06', 'c_food', 300), // Sunday
      tx('r', '2026-09-01', 'c_rent', 550),
      tx('i', '2026-09-25', 'c_inc', 1000),
    ]);
    expect(a.foodTotal).toBe(450);
    expect(a.foodPercentage).toBe('45.0');
    expect(a.foodPctOfIncome).toBe('45.0');
    // Sept 2026: 8 weekend days, 22 weekdays
    expect(a.foodWorkdayAvg).toBeCloseTo(150 / 22);
    expect(a.foodHolidayAvg).toBeCloseTo(300 / 8);
    expect(a.maxFoodDayAmount).toBe(300);
  });

  it('a group named like rent/food counts by keyword when the matching group id is another one', () => {
    const g2 = [...groups, { id: 'g_rent2', name: 'ค่าเช่าโกดัง', type: 'expense', allocation_type: 'need', order_index: 9 },
      { id: 'g_food2', name: 'อาหารแมว', type: 'expense', allocation_type: 'want', order_index: 10 }];
    const c2 = [...cats, { id: 'c_r2', name: 'โกดัง', type: 'expense', cashflowGroup: 'g_rent2' }, { id: 'c_f2', name: 'แมว', type: 'expense', cashflowGroup: 'g_food2' }];
    const a = month([tx('1', '2026-09-01', 'c_r2', 1000), tx('2', '2026-09-01', 'c_f2', 70)], { cashflowGroups: g2, categories: c2 });
    expect(a.rentTotal).toBe(1000);
    expect(a.foodTotal).toBe(70);
  });

  it('food dated after today stays in the total but not in the per-day average', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 8, 9, 12)); // 9 days of September have passed
    const a = month([
      tx('1', '2026-09-03', 'c_food', 900),
      tx('2', '2026-09-20', 'c_food', 270), // entered ahead
    ]);
    expect(a.foodTotal).toBe(1170);
    expect(a.foodDailyAvg).toBeCloseTo(900 / 9);
    expect(a.foodAhead).toBe(270);
  });

  it('a finished month has nothing ahead', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 10, 9, 12));
    expect(month([tx('1', '2026-09-20', 'c_food', 270)]).foodAhead).toBe(0);
  });

  it('no spending: percentages are 0, no busiest day', () => {
    const a = month([tx('i', '2026-09-25', 'c_inc', 1000)]);
    expect(a.foodPercentage).toBe(0);
    expect(a.maxFoodDayAmount).toBe(0);
  });
});

describe('want categories', () => {
  it('top 4 by amount with share of all WANT spending', () => {
    const a = month([
      tx('1', '2026-09-01', 'c_movie', 400), tx('2', '2026-09-01', 'c_game', 300),
      tx('3', '2026-09-01', 'c_bar', 200), tx('4', '2026-09-01', 'c_book', 50),
      tx('5', '2026-09-01', 'c_toy', 50), tx('n', '2026-09-01', 'c_food', 999),
    ]);
    expect(a.wantTotal).toBe(1000);
    expect(a.needTotal).toBe(999);
    expect(a.topWantCategories.map((c: any) => [c.name, c.pctOfWant])).toEqual([
      ['หนัง', '40'], ['เกม', '30'], ['บาร์', '20'], ['หนังสือ', '5'],
    ]);
    expect(a.topWantCategories[0].icon).toBe('film');
    expect(a.topWantCategories[1].icon).toBe('shopping-bag');
  });

  it('a row tagged WANT counts even in a NEED group; unknown categories fall back', () => {
    const a = month([tx('1', '2026-09-01', 'c_food', 100, { allocation_type: 'want' }), tx('2', '2026-09-01', 'gone', 30, { allocation_type: 'want' })]);
    expect(a.topWantCategories.map((c: any) => c.name)).toEqual(['ข้าว', 'อื่นๆ']);
  });
});

describe('chart filters', () => {
  const rows = [tx('1', '2026-09-01', 'c_food', 100), tx('2', '2026-09-01', 'c_movie', 40), tx('3', '2026-09-02', 'c_game', 10)];

  const charted = (over: Record<string, unknown>) => Object.keys(month(rows, over).monthlyCatMap).sort();

  it('NEED / WANT and a category list (by id or name) narrow the chart', () => {
    expect(charted({ hideFixedExpenses: true })).toEqual(['c_game', 'c_movie']);
    expect(charted({ hideWantExpenses: true })).toEqual(['c_food']);
    expect(charted({ dashboardCategory: ['c_movie', 'เกม'] })).toEqual(['c_game', 'c_movie']);
    expect(charted({ dashboardCategory: 'c_food' })).toEqual(['c_food']);
  });

  it('and nothing but the chart', () => {
    const panels = (over: Record<string, unknown> = {}) => {
      const { categoryTotal, sortedCats, sortedGroups, sortedAllocation, topWantCategories, allocationEvolution, totalExpense } = month(rows, over);
      return { categoryTotal, sortedCats, sortedGroups, sortedAllocation, topWantCategories, allocationEvolution, totalExpense };
    };
    const all = panels();
    expect(all.categoryTotal).toBe(150);
    for (const over of [{ hideFixedExpenses: true }, { hideWantExpenses: true }, { dashboardCategory: ['c_movie'] }]) expect(panels(over)).toEqual(all);
  });

  it('rows of a deleted category count in the total but are not listed as a category', () => {
    const a = month([...rows, tx('g', '2026-09-03', 'gone', 5)]);
    expect(a.categoryTotal).toBe(155);
    expect(a.sortedCats.map((c: any) => c.id)).toEqual(['c_food', 'c_movie', 'c_game']);
  });
});

describe('rows without a group', () => {
  it('fall into the first group of their type', () => {
    const c2 = [...cats, { id: 'c_i2', name: 'โบนัส', type: 'income' }, { id: 'c_s2', name: 'ทอง', type: 'savings' }, { id: 'c_e2', name: 'จิปาถะ', type: 'expense' }];
    const a = month([tx('1', '2026-09-01', 'c_i2', 100), tx('2', '2026-09-01', 'c_s2', 30), tx('3', '2026-09-01', 'c_e2', 20)], { categories: c2 });
    const m = a.sortedCashflow[0];
    expect(m.groups.g_inc).toBe(100);
    expect(m.groups.g_sav).toBe(30);
    expect(m.groups.g_food).toBe(20);
    expect(a.totalIncome).toBe(100);
    expect(a.totalSavings).toBe(30);
  });
});

describe('forecast status', () => {
  const at = (rows: any[], day = 10) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, day, 12)); // Sept has 30 days
    return month(rows).forecastingDetails!;
  };

  // Day 10 of 30, income 30,000: spending E so far projects 3E for the month → leftover = (30,000 − 3E) / 30,000.
  // The pace badge warns BEFORE the deficit, against the app's own leftover target (BUDGET_RULES.surplus.min = 20%,
  // the SAVE share of 50/30/20): under 20% → over the plan, under 25% (20% / WARN_AT) → near the ceiling.
  const pace = (spent: number, day = 10) => at([tx('i', '2026-09-01', 'c_inc', 30000), tx('e', '2026-09-05', 'c_movie', spent)], day).paceStatus;

  it('mid-month: leftover of 25% or more is on track', () => {
    expect(pace(7400).code).toBe('ON_TRACK'); // 26%
    expect(pace(7500).code).toBe('ON_TRACK'); // exactly 25%
  });

  it('mid-month: leftover under 25% is near the ceiling (info), still before any deficit', () => {
    expect(pace(7510)).toMatchObject({ code: 'MODERATE', label: 'ใกล้เพดาน' }); // 24.9%
    expect(pace(8000).code).toBe('MODERATE'); // exactly 20%: the target is still met
  });

  it('mid-month: leftover under the 20% target is over the plan (amber), still before any deficit', () => {
    expect(pace(8010)).toMatchObject({ code: 'OVER_PACING', label: 'ใช้เร็วเกินแผน' }); // 19.9%
    expect(pace(10000).code).toBe('OVER_PACING'); // exactly 0: nothing left, but not negative
  });

  it('a projected deficit is critical', () => {
    const f = at([tx('i', '2026-09-01', 'c_inc', 30000), tx('e', '2026-09-05', 'c_movie', 10010)]);
    expect(f.paceStatus).toMatchObject({ code: 'CRITICAL', label: 'เกินงบประมาณ' });
    expect(f.eomStatus.code).toBe('DEFICIT');
  });

  it('spentSoFar counts bills and daily spending up to today, not rows dated ahead', () => {
    const f = at([tx('i', '2026-09-01', 'c_inc', 30000), tx('r', '2026-09-02', 'c_rent', 4000), tx('e', '2026-09-05', 'c_movie', 1000), tx('p', '2026-09-20', 'c_movie', 700)]);
    expect(f.spentSoFar).toBe(5000);
  });

  it('the last day uses what was really spent (no projection left)', () => {
    expect(pace(24300, 30).code).toBe('OVER_PACING'); // 19% left
    expect(pace(23000, 30).code).toBe('MODERATE'); // 23.3%
    expect(pace(22000, 30).code).toBe('ON_TRACK'); // 26.7%
  });

  it('the end-of-month badge calls under 20% (the same target) "เหลือน้อย"', () => {
    expect(at([tx('i', '2026-09-01', 'c_inc', 30000), tx('e', '2026-09-05', 'c_movie', 8200)]).eomStatus.code).toBe('TIGHT'); // 18%
    expect(at([tx('i', '2026-09-01', 'c_inc', 30000), tx('e', '2026-09-05', 'c_movie', 8000)]).eomStatus.code).toBe('STABLE'); // exactly 20%
  });

  it('end-of-month bucket: tight under 5%', () => {
    expect(at([tx('i', '2026-09-01', 'c_inc', 30000), tx('e', '2026-09-05', 'c_movie', 9700)]).eomStatus.code).toBe('TIGHT'); // 29100 → 3%
  });

  it('25% (target / WARN_AT) and up is "เหลือเงินมาก"', () => {
    expect(at([tx('i', '2026-09-01', 'c_inc', 30000), tx('e', '2026-09-05', 'c_movie', 7500)]).eomStatus.code).toBe('EXCELLENT');
    expect(at([tx('i', '2026-09-01', 'c_inc', 30000), tx('e', '2026-09-05', 'c_movie', 7600)]).eomStatus.code).toBe('STABLE');
  });

  it('no income: surplus % is 0, required cuts are reported', () => {
    const f = at([tx('e', '2026-09-05', 'c_movie', 1000)]);
    expect(f.projectedSurplusPct).toBe(0);
    expect(f.requiredReduction).toBe(3000);
    expect(f.safeToSpend).toBe(0);
    expect(f.requiredDailyReduction).toBe(100);
  });

  it('not the current month: no forecast', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 10, 12));
    const a = month([tx('e', '2026-09-05', 'c_movie', 1000)]);
    expect(a.showForecasting).toBe(false);
    expect(a.forecastingDetails).toBeNull();
  });
});

describe('forecast: fixed bills, missing rows and one-off days', () => {
  const allGroups = [...groups, { id: 'g_bonus', name: 'พิเศษ/โบนัส', type: 'income', allocation_type: null, order_index: 7 }];
  const allCats = [...cats, { id: 'c_bonus', name: 'โบนัส', type: 'income', cashflowGroup: 'g_bonus' }];
  const income = tx('i', '2026-09-01', 'c_inc', 30000);
  const forecast = (rows: any[], day = 5) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, day, 12));
    return month(rows, { categories: allCats, cashflowGroups: allGroups }).forecastingDetails!;
  };

  it('a subscription is paid once: it counts as fixed and is not multiplied by the remaining days', () => {
    const f = forecast([income, tx('m', '2026-09-03', 'c_movie', 500), tx('s', '2026-09-05', 'c_soft', 1000)]);
    expect(f.fixedTotal).toBe(1000);
    expect(f.variableUpToToday).toBe(500);
    expect(f.projectedExpense).toBe(4000); // 1000 + 500 + 100/day * 25
  });

  it('a subscription dated ahead is fixed already, once', () => {
    const f = forecast([income, tx('m', '2026-09-03', 'c_movie', 500), tx('s', '2026-09-20', 'c_soft', 1000)]);
    expect(f.fixedTotal).toBe(1000);
    expect(f.projectedExpense).toBe(4000);
  });

  const billHistory = [
    tx('r7', '2026-07-31', 'c_rent', 4500), tx('r8', '2026-08-31', 'c_rent', 4500),
    tx('e7', '2026-07-31', 'c_elec', 1400), tx('e8', '2026-08-31', 'c_elec', 1500),
  ];

  it('a monthly bill not logged yet is expected at its latest amount', () => {
    const f = forecast([income, tx('m', '2026-09-03', 'c_movie', 500), ...billHistory]);
    expect(f.pendingFixed).toBe(6000);
    expect(f.pendingFixedItems).toEqual(expect.arrayContaining([{ name: 'ค่าเช่า/ค่าหอพัก', amount: 4500 }, { name: 'ค่าไฟ', amount: 1500 }]));
    expect(f.fixedTotal).toBe(6000);
    expect(f.projectedExpense).toBe(9000); // 6000 + 500 + 100/day * 25
    expect(f.safeToSpend).toBe(940); // (30000 - 6000 - 500) / 25
  });

  it('a bill already entered, even ahead of its date, is not expected again', () => {
    const f = forecast([income, tx('m', '2026-09-03', 'c_movie', 500), ...billHistory, tx('r9', '2026-09-30', 'c_rent', 4600)]);
    expect(f.pendingFixed).toBe(1500);
    expect(f.pendingFixedItems).toEqual([{ name: 'ค่าไฟ', amount: 1500 }]);
    expect(f.fixedTotal).toBe(6100);
  });

  it('a bill seen in only one earlier month is not treated as monthly', () => {
    const f = forecast([income, tx('m', '2026-09-03', 'c_movie', 500), tx('r8', '2026-08-31', 'c_rent', 4500)]);
    expect(f.pendingFixed).toBe(0);
    expect(f.pendingFixedItems).toEqual([]);
  });

  it('a service that skipped last month has stopped: it is not expected again', () => {
    const f = forecast([income, tx('m', '2026-09-03', 'c_movie', 500), tx('g6', '2026-06-02', 'c_soft', 750, { description: 'Gemini Pro' }), tx('g7', '2026-07-02', 'c_soft', 750, { description: 'Gemini Pro' })]);
    expect(f.pendingFixed).toBe(0);
  });

  it('a salary that skipped last month is not expected either', () => {
    const f = forecast([tx('m', '2026-09-03', 'c_movie', 500), tx('p6', '2026-06-25', 'c_inc', 25000), tx('p7', '2026-07-25', 'c_inc', 25000)]);
    expect(f.estimatedIncome).toBe(0);
  });

  const salaryHistory = [tx('p7', '2026-07-25', 'c_inc', 25000), tx('p8', '2026-08-25', 'c_inc', 25000)];

  it('a salary not logged yet is estimated for the ceiling; a one-time bonus is not', () => {
    const f = forecast([tx('m', '2026-09-03', 'c_movie', 500), tx('b', '2026-09-02', 'c_bonus', 24), tx('b8', '2026-08-02', 'c_bonus', 9000), ...salaryHistory]);
    expect(f.estimatedIncome).toBe(25000);
    expect(f.maxAllowedExpense).toBe(25024);
    expect(f.projectedSurplus).toBe(25024 - 3000);
  });

  it('a salary already entered ahead needs no estimate', () => {
    const f = forecast([tx('m', '2026-09-03', 'c_movie', 500), tx('p9', '2026-09-25', 'c_inc', 25500), ...salaryHistory]);
    expect(f.estimatedIncome).toBe(0);
    expect(f.maxAllowedExpense).toBe(25500);
  });

  it('pay-cycle view looks for the missing bills in earlier cycles', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 8, 1, 12)); // day 8 of the 25 Aug – 24 Sep cycle
    const a = run({
      transactions: [tx('p6', '2026-06-25', 'c_inc', 25000), tx('p7', '2026-07-25', 'c_inc', 25000), tx('r6', '2026-07-20', 'c_rent', 4500), tx('r7', '2026-08-20', 'c_rent', 4500)],
      categories: allCats, cashflowGroups: allGroups, filterPeriod: 'cycle:2026-08',
    });
    expect(a.forecastingDetails!.estimatedIncome).toBe(25000);
    expect(a.forecastingDetails!.pendingFixed).toBe(4500);
  });

  const normalAugust = Array.from({ length: 25 }, (_, i) => tx(`a${i}`, `2026-08-${String(i + 1).padStart(2, '0')}`, 'c_movie', 100));
  const septemberWithBigBuy = [100, 5000, 100, 100, 100].map((amt, i) => tx(`d${i}`, `2026-09-0${i + 1}`, 'c_movie', amt));

  it('a big day counts as spent, but only the usual part of it carries on', () => {
    const f = forecast([income, ...normalAugust, ...septemberWithBigBuy]);
    expect(f.variableUpToToday).toBe(5400);
    expect(f.actualDailyVariableAvg).toBe(100); // 4900 above a usual day (100) stays out of the pace
    expect(f.oneOffExcluded).toBe(4900);
    expect(f.projectedExpense).toBe(5400 + 100 * 25);
  });

  it('a big day late in the month is not spread over the days left either', () => {
    const lateBuy = [...[100, 100, 100, 100, 100].map((amt, i) => tx(`d${i}`, `2026-09-0${i + 1}`, 'c_movie', amt)), tx('ssd', '2026-09-18', 'c_movie', 8500)];
    const f = forecast([income, ...normalAugust, ...lateBuy], 18);
    expect(f.oneOffExcluded).toBe(8400);
    expect(f.actualDailyVariableAvg).toBeCloseTo(600 / 18);
    expect(f.projectedExpense).toBeCloseTo(9000 + (600 / 18) * 12);
  });

  it('on the last day nothing is left to project', () => {
    const f = forecast([income, ...normalAugust, ...septemberWithBigBuy], 30);
    expect(f.projectedExpense).toBe(5400);
  });

  it('rent days do not raise the limit of a usual day', () => {
    const rentDays = Array.from({ length: 5 }, (_, i) => tx(`r${i}`, `2026-08-${26 + i}`, 'c_rent', 9000));
    const f = forecast([income, ...normalAugust, ...rentDays, ...septemberWithBigBuy]);
    expect(f.actualDailyVariableAvg).toBe(100);
  });

  describe('daily habits and lumpy groups', () => {
    const foodAugust = Array.from({ length: 25 }, (_, i) => tx(`fa${i}`, `2026-08-${String(i + 1).padStart(2, '0')}`, 'c_food', i % 2 ? 200 : 100)); // usual day up to 200
    const foodSeptember = [1, 2, 3, 4, 5].map(d => tx(`fs${d}`, `2026-09-0${d}`, 'c_food', 100));
    const rareFun = [tx('ma', '2026-08-10', 'c_movie', 300), tx('mb', '2026-08-20', 'c_movie', 300)]; // 2 of 25 spending days

    it('a group seen on few days before is not multiplied by the days left', () => {
      const f = forecast([income, ...foodAugust, ...rareFun, ...foodSeptember, tx('m', '2026-09-03', 'c_movie', 80)]); // a usual-sized day
      expect(f.variableUpToToday).toBe(580);
      expect(f.actualDailyVariableAvg).toBe(100);
      expect(f.oneOffExcluded).toBe(80);
      expect(f.projectedExpense).toBe(580 + 100 * 25);
    });

    it('a planned row of such a group is added in full, even a small one', () => {
      const f = forecast([income, ...foodAugust, ...rareFun, ...foodSeptember, tx('m', '2026-09-18', 'c_movie', 60)]);
      expect(f.projectedExpense).toBe(500 + 100 * 25 + 60);
    });

    it('a group seen on a quarter of the spending days or more is a habit: its pace carries on', () => {
      const oftenFun = Array.from({ length: 10 }, (_, i) => tx(`mo${i}`, `2026-08-${String(i + 1).padStart(2, '0')}`, 'c_movie', 50));
      const funSeptember = [1, 2, 3, 4, 5].map(d => tx(`ms${d}`, `2026-09-0${d}`, 'c_movie', 50));
      const f = forecast([income, ...foodAugust, ...oftenFun, ...foodSeptember, ...funSeptember]);
      expect(f.actualDailyVariableAvg).toBe(150);
      expect(f.oneOffExcluded).toBe(0);
    });
  });

  describe('rows planned ahead', () => {
    const usualSeptember = [100, 100, 100, 100, 100].map((amt, i) => tx(`d${i}`, `2026-09-0${i + 1}`, 'c_movie', amt));

    it('the big part of a planned day is added once on top of the usual pace', () => {
      const f = forecast([income, ...normalAugust, ...usualSeptember, tx('bill', '2026-09-18', 'c_movie', 1000)]);
      expect(f.variableUpToToday).toBe(500);
      expect(f.projectedVariableRemaining).toBe(100 * 25 + 900);
      expect(f.projectedExpense).toBe(500 + 100 * 25 + 900);
      expect(f.safeToSpend).toBe((30000 - 500 - 900) / 25);
    });

    it('a small planned row is already inside the usual pace', () => {
      const f = forecast([income, ...normalAugust, ...usualSeptember, tx('wash', '2026-09-18', 'c_movie', 80)]);
      expect(f.projectedExpense).toBe(500 + 100 * 25);
    });

    it('planned rent is counted as fixed, not again as a big day', () => {
      const f = forecast([income, ...normalAugust, ...usualSeptember, tx('r', '2026-09-30', 'c_rent', 4500)]);
      expect(f.projectedExpense).toBe(4500 + 500 + 100 * 25);
    });

    it('with too little history a planned row adds nothing (no usual day to compare)', () => {
      const f = forecast([income, ...normalAugust.slice(0, 19), ...usualSeptember, tx('bill', '2026-09-18', 'c_movie', 1000)]);
      expect(f.projectedExpense).toBe(500 + 100 * 25);
    });
  });

  it('with too little history every day counts in full', () => {
    const f = forecast([income, ...normalAugust.slice(0, 19), ...septemberWithBigBuy]);
    expect(f.actualDailyVariableAvg).toBe(1080);
    expect(f.oneOffExcluded).toBe(0);
    expect(f.projectedExpense).toBe(5400 + 1080 * 25);
  });

  it('reports the spending that still reaches the 20% leftover target', () => {
    const f = forecast([income, tx('m', '2026-09-05', 'c_movie', 8200)], 10);
    expect(f.projectedExpense).toBe(24600);
    expect(f.targetExpense).toBe(24000); // 80% of income
    expect(f.targetShortfall).toBe(600);
    expect(f.safeToSpendForTarget).toBe(790); // (24000 - 8200) / 20
    expect(f.safeToSpend).toBe(1090); // (30000 - 8200) / 20
  });

  it('once the target is out of reach the daily amount for it is zero, not negative', () => {
    const f = forecast([income, tx('m', '2026-09-05', 'c_movie', 25000)], 10);
    expect(f.safeToSpendForTarget).toBe(0);
  });

  it('on or under the target nothing is short', () => {
    expect(forecast([income, tx('m', '2026-09-05', 'c_movie', 8000)], 10).targetShortfall).toBe(0);
    expect(forecast([income, tx('m', '2026-09-05', 'c_movie', 7000)], 10).targetShortfall).toBe(0);
  });

  describe('range from the months before', () => {
    const today = tx('m', '2026-09-03', 'c_movie', 500); // pace 100/day, 25 days left
    const august = tx('a', '2026-08-20', 'c_movie', 1300); // 26 days after day 5: 50/day
    const july = tx('j', '2026-07-20', 'c_movie', 7800); // 26 days after day 5: 300/day
    const june = tx('n', '2026-06-20', 'c_movie', 5000); // 25 days after day 5: 200/day

    it('spans the lowest and highest rest-of-month pace, on top of what is committed', () => {
      const f = forecast([income, today, august, july, june, tx('r', '2026-09-30', 'c_rent', 1000)]);
      expect(f.projectedRange).toEqual({ low: 1000 + 500 + 50 * 25, high: 1000 + 500 + 300 * 25 });
    });

    it('a monthly bill not logged yet is inside both ends', () => {
      const bills = [tx('r7', '2026-07-31', 'c_rent', 4000), tx('r8', '2026-08-31', 'c_rent', 4000)];
      const f = forecast([income, today, august, july, ...bills]);
      expect(f.projectedRange).toEqual({ low: 4000 + 500 + 50 * 25, high: 4000 + 500 + 300 * 25 });
    });

    it('only the days after today count from those months', () => {
      const f = forecast([income, today, august, july, tx('early', '2026-08-02', 'c_movie', 99999)]);
      expect(f.projectedRange).toEqual({ low: 500 + 50 * 25, high: 500 + 300 * 25 });
    });

    it('rent and subscriptions in those months are not daily pace', () => {
      const f = forecast([income, today, august, july, tx('r', '2026-08-31', 'c_rent', 99999), tx('s', '2026-08-30', 'c_soft', 99999)]);
      expect(f.projectedRange!.high).toBe(500 + 300 * 25);
    });

    it('always contains the forecast: today can be the lowest or the highest', () => {
      const quiet = tx('q', '2026-08-20', 'c_movie', 260); // 10/day
      const quieter = tx('w', '2026-07-20', 'c_movie', 520); // 20/day
      const high = forecast([income, today, quiet, quieter]);
      expect(high.projectedRange).toEqual({ low: 500 + 10 * 25, high: high.projectedExpense });
      const low = forecast([income, tx('m', '2026-09-03', 'c_movie', 50), august, july]);
      expect(low.projectedRange!.low).toBe(low.projectedExpense);
    });

    it('a month that stopped early counts as a quiet rest of month', () => {
      const f = forecast([income, today, tx('a', '2026-08-02', 'c_movie', 100), july]);
      expect(f.projectedRange!.low).toBe(500);
    });

    it('needs two months of spending to say anything', () => {
      expect(forecast([income, today, august]).projectedRange).toBeNull();
      expect(forecast([income, today, august, tx('r', '2026-07-31', 'c_rent', 4000)]).projectedRange).toBeNull(); // a rent-only month is no pace
    });

    it('nothing left to project on the last day', () => {
      expect(forecast([income, today, august, july], 30).projectedRange).toBeNull();
    });

    it('pay-cycle view compares cycle days', () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date(2026, 7, 29, 12)); // day 5 of the 25 Aug – 24 Sep cycle, 26 days left
      const a = run({
        transactions: [
          tx('t', '2026-08-26', 'c_movie', 500),
          tx('p', '2026-08-10', 'c_movie', 2600), // cycle 25 Jul – 24 Aug: 26 days after day 5, 100/day
          tx('q', '2026-07-10', 'c_movie', 5200), // cycle 25 Jun – 24 Jul: 25 days after day 5, 208/day
        ],
        categories: allCats, cashflowGroups: allGroups, filterPeriod: 'cycle:2026-08',
      });
      expect(a.forecastingDetails!.projectedRange).toEqual({ low: 500 + 100 * 26, high: 500 + 208 * 26 });
    });
  });

  it('a monthly row outside rent and subscriptions stays in the daily pace, it is never "expected"', () => {
    const f = forecast([income, tx('g7', '2026-07-10', 'c_movie', 900, { description: 'ตั๋วรายเดือน' }), tx('g8', '2026-08-10', 'c_movie', 900, { description: 'ตั๋วรายเดือน' })]);
    expect(f.pendingFixed).toBe(0);
    expect(f.pendingFixedItems).toEqual([]);
  });

  it('a usual day is set by the 90th percentile of the spending days before', () => {
    const history = Array.from({ length: 25 }, (_, i) => tx(`h${i}`, `2026-08-${String(i + 1).padStart(2, '0')}`, 'c_movie', i < 19 ? 100 : 300));
    const f = forecast([income, ...history, ...septemberWithBigBuy]); // 22nd of the 25 sorted days = 300, so 4700 of the big day is excess
    expect(f.actualDailyVariableAvg).toBe(1080 - 4700 / 5);
  });

  it('a big subscription day is fixed already: it is not a big living day too', () => {
    const f = forecast([income, ...normalAugust, ...[100, 100, 100, 100, 100].map((amt, i) => tx(`d${i}`, `2026-09-0${i + 1}`, 'c_movie', amt)), tx('s', '2026-09-02', 'c_soft', 5000)]);
    expect(f.actualDailyVariableAvg).toBe(100);
    expect(f.oneOffExcluded).toBe(0);
  });

  it('a daily-spend row dated ahead has not been spent yet', () => {
    const f = forecast([income, tx('m', '2026-09-03', 'c_movie', 500), tx('later', '2026-09-20', 'c_movie', 900)]);
    expect(f.variableUpToToday).toBe(500);
  });
});

describe('period-over-period window', () => {
  const prevRows = (dates: string[]) => dates.map((d, i) => tx(`p${i}`, d, 'c_movie', 10));
  const label = (period: string, rows: any[] = []) => {
    const a = run({ transactions: rows, categories: cats, cashflowGroups: groups, filterPeriod: period });
    return [a.periodLabel, a.prevTotals.expense];
  };

  // Quarter / half / year compare month by month, so the current period has rows in both edge months
  // (past periods, so every month has started whatever today is).
  it('quarter: the previous quarter, wrapping to Q4 of last year', () => {
    expect(label('2025-Q1', prevRows(['2024-09-30', '2024-10-01', '2024-12-31', '2025-01-01', '2025-03-31']))).toEqual(['QoQ', 20]);
    expect(label('2025-Q3', prevRows(['2025-03-31', '2025-04-01', '2025-06-30', '2025-07-01', '2025-09-30']))).toEqual(['QoQ', 20]);
  });

  it('half year: H1 looks at last year\'s H2, H2 at H1', () => {
    expect(label('2025-H1', prevRows(['2024-06-30', '2024-07-01', '2024-12-31', '2025-01-01', '2025-06-30']))).toEqual(['HoH', 20]);
    expect(label('2025-H2', prevRows(['2024-12-31', '2025-01-01', '2025-06-30', '2025-07-01', '2025-12-31']))).toEqual(['HoH', 20]);
  });

  it('year: the year before', () => {
    expect(label('2025', prevRows(['2023-12-31', '2024-01-01', '2024-12-31', '2025-01-01', '2025-12-31']))).toEqual(['YoY', 20]);
  });

  it('year: a month with nothing the year before is left out of the comparison', () => {
    const a = run({ transactions: prevRows(['2024-12-31', '2025-01-01', '2025-12-31']), categories: cats, cashflowGroups: groups, filterPeriod: '2025' });
    expect(a.prevTotals).toMatchObject({ expense: 10, months: ['2025-12'], current: { income: 0, expense: 10 } });
  });

  it('month: the month before, across a year end', () => {
    expect(label('2026-01', prevRows(['2025-11-30', '2025-12-01', '2025-12-31', '2026-01-01']))).toEqual(['MoM', 20]);
  });

  it('pay cycle: the cycle before (25 → 24)', () => {
    expect(label('cycle:2026-10', prevRows(['2026-09-24', '2026-09-25', '2026-10-24', '2026-10-25']))).toEqual(['MoM', 20]);
  });

  it('a range: the same number of days right before it', () => {
    // rows on 1 Aug and 31 Oct span the range (92 days); previous = 1 May → 31 Jul
    expect(label('2026-08_2026-10', prevRows(['2026-04-30', '2026-05-01', '2026-07-31', '2026-08-01', '2026-10-31']))).toEqual(['PoP', 20]);
  });

  it('all time has nothing before it', () => {
    expect(label('ALL', prevRows(['2026-01-01']))).toEqual(['ALL', 0]);
  });
});

describe('backend summary', () => {
  const summary = { summary: { income: 9, expense: 8, savings: 7 }, monthly: [{ month: '2026-08', income: 5, expense: 4, savings: 3, groups: { g_food: 4 } }] };

  it('a range uses the backend totals and monthly rows', () => {
    const a = run({ transactions: [tx('e', '2026-08-05', 'c_food', 100)], categories: cats, cashflowGroups: groups, filterPeriod: '2026-08_2026-09', summaryData: summary });
    expect([a.totalIncome, a.totalExpense, a.totalSavings]).toEqual([9, 8, 7]);
    expect(a.sortedCashflow.find((m: any) => m.monthStr === '2026-08')).toMatchObject({ income: 5, totalExp: 4, totalSav: 3, groups: { g_food: 4 } });
  });

  it('a single month keeps its own row totals', () => {
    const a = run({ transactions: [tx('e', '2026-08-05', 'c_food', 100)], categories: cats, cashflowGroups: groups, filterPeriod: '2026-08', summaryData: summary });
    expect(a.totalExpense).toBe(100);
  });

  it('a summary without parts changes nothing', () => {
    const a = run({ transactions: [tx('e', '2026-08-05', 'c_food', 100)], categories: cats, cashflowGroups: groups, filterPeriod: '2026-08_2026-09', summaryData: {} });
    expect(a.totalExpense).toBe(100);
  });

  it('a monthly row without groups gets an empty map', () => {
    const a = run({ transactions: [], categories: cats, cashflowGroups: groups, filterPeriod: '2026', summaryData: { monthly: [{ month: '2026-01', income: 1, expense: 0, savings: 0 }] } });
    expect(a.sortedCashflow[0].groups).toEqual({});
  });
});
