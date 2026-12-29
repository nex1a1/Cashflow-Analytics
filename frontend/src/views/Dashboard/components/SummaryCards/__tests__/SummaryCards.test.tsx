// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import SummaryCards, { DailyHabits, Limits, SpendingPlan } from '..';
import { Headline } from '../Headline';
import { q, byText, type } from '@/test-utils/dom';
import type { SummaryAnalytics, ForecastingDetails } from '../types';

// Real cards, real thresholds. Only the dashboard context is replaced.
const h = vi.hoisted(() => ({ analytics: null as unknown, skeleton: false }));
vi.mock('@/views/Dashboard/context/DashboardContext', () => ({
  useDashboardContext: () => ({ analytics: h.analytics, showSkeleton: h.skeleton, filterPeriod: '2026-09' }),
}));
// the budget column has its own tests (BudgetBurnup.test.tsx)
vi.mock('@/views/Dashboard/components/BudgetBurnup', () => ({ default: () => null }));

const days = (n: number) => Array.from({ length: n }, (_, i) => `2026-09-${String(i + 1).padStart(2, '0')}`);

/** A healthy month: nothing breaches a rule. 30 days, income 30,000, expense 20,000 (NEED 14,000 + WANT 6,000). */
const healthy: SummaryAnalytics = {
  totalIncome: 30_000, totalExpense: 20_000, netCashflow: 10_000, savingsRate: 33.3, totalSavings: 3_000,
  datesInPeriod: days(30), prevTotals: { income: 0, expense: 0, txCount: 0 }, periodLabel: 'MoM',
  dailyAvg: 666.67, livingDailyAvg: 466.67, foodPercentage: 15, foodTotal: 3_000, foodDailyAvg: 100, foodPctOfIncome: 10, foodWorkdayAvg: 150, foodHolidayAvg: 100,
  dailyWorkdayAvg: 700, dailyHolidayAvg: 600, maxFoodDayAmount: 450, wantTotal: 6_000, needTotal: 14_000, topWantCategories: [],
  rentPercentage: 20, rentTotal: 6_000, rentSub: { rent: 5_000, electricity: 600, internet: 400, water: 0 },
  subscriptionTotal: 900, subscriptionPctOfIncome: 3, subscriptionPercentage: 4.5, subscriptionCount: 3, subscriptionSub: {},
  topSubscriptionServices: [{ name: 'Netflix', amount: 419 }, { name: 'Spotify', amount: 481 }],
  projectedExpense: 20_000, safeToSpend: 500, projectedSurplus: 10_000,
};
const withData = (over: Partial<SummaryAnalytics> = {}): SummaryAnalytics => ({ ...healthy, ...over });

let root: Root | null = null;
let container: HTMLElement | null = null;
const mountNode = (node: React.ReactElement) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(node));
};
const show = (over: Partial<SummaryAnalytics> = {}, skeleton = false) => {
  h.analytics = withData(over);
  h.skeleton = skeleton;
  mountNode(<><SummaryCards /><Limits /><SpendingPlan /><DailyHabits /></>);
};
const remount = (over: Partial<SummaryAnalytics> = {}) => {
  act(() => root!.unmount()); container!.remove();
  show(over);
};
const text = () => document.body.textContent ?? '';
/** One rule of the limits board, or a panel. */
const row = (label: string) => q(`li[aria-label="${label}"]`)!;
const level = (label: string) => row(label).dataset.level;
const panel = (label: string) => q(`[aria-label="${label}"]`)!.textContent!;
const overBadges = () => document.querySelectorAll('li[data-level="over"]').length;
const nearBadges = () => document.querySelectorAll('li[data-level="warn"]').length;
const pill = (startsWith: string) => [...document.querySelectorAll<HTMLElement>('[title]')].find(d => d.textContent?.startsWith(startsWith));

beforeEach(() => { h.analytics = null; h.skeleton = false; });
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
});

describe('Headline — income, expense, money left', () => {
  it('shows the three totals with per-day averages over the days in the period', () => {
    show();
    const t = text();
    expect(t).toContain('30,000.00'); // รายรับรวม
    expect(t).toContain('20,000.00'); // รายจ่ายรวม
    expect(t).toContain('10,000.00'); // เงินเหลือสุทธิ
    expect(t).toContain('เฉลี่ย ฿1,000/วัน'); // 30,000 / 30
    expect(t).toContain('เฉลี่ย ฿667/วัน'); // 20,000 / 30
  });

  it('mid-period: income spreads over the whole period, expense uses the spent-so-far average, plan gets its own line', () => {
    show({
      elapsedDays: 6, dailyAvg: 500,
      vitals: { income: 30_000, expense: 20_000, savings: 3_000, net: 10_000, savingsRate: 33.3, planned: { income: 0, expense: 0, savings: 0 }, ahead: { income: 0, expense: 17_000 } },
    });
    expect(text()).toContain('เฉลี่ย ฿1,000/วัน'); // 30,000 / 30, not / 6
    expect(text()).toContain('เฉลี่ย ฿500/วัน'); // not 20,000 / 6
    expect(text()).toContain('จ่ายแล้ว ฿3,000แผน ฿17,000');
  });

  it('with no income it says there is nothing to compare with instead of a 0% share', () => {
    show({ totalIncome: 0, totalExpense: 500, netCashflow: -500, savingsRate: 0 });
    expect(text()).toContain('ไม่มีรายรับให้เทียบ');
    expect(text()).not.toMatch(/NaN|Infinity/);
  });

  it('a healthy surplus is green and says how much of it was invested', () => {
    show();
    expect(pill('เหลือ 33.3%')!.className).toContain('text-income');
    expect(pill('เหลือ 33.3%')!.textContent).not.toContain('ต่ำกว่าเกณฑ์');
    expect(text()).toContain('ในนั้นลงทุน ฿3,000.00');
  });

  it('a surplus under the rule is amber and says it is below the rule — still not a deficit', () => {
    show({ netCashflow: 1_500, savingsRate: 5 });
    const p = pill('เหลือ 5.0%')!;
    expect(p.className).toContain('text-warn');
    expect(p.textContent).toContain('ต่ำกว่าเกณฑ์');
    expect(byText('span', 'ขาดดุล')).toBeNull();
  });

  it('a deficit is danger, says "ขาดดุล" and drops the surplus wording', () => {
    show({ totalExpense: 33_000, netCashflow: -3_000, savingsRate: -10 });
    expect(pill('เหลือ -10.0%')!.className).toContain('text-danger');
    expect(byText('span', 'ขาดดุล')).not.toBeNull();
    expect(pill('เหลือ -10.0%')!.textContent).not.toContain('ต่ำกว่าเกณฑ์');
  });

  it('says "ช่วงแรก" when there is no earlier period to compare with', () => {
    show();
    expect([...document.querySelectorAll('[title]')].filter(d => d.textContent === 'ช่วงแรก')).toHaveLength(3);
  });

  it('compares with the previous month when there is prior data: income up, expense down, both good', () => {
    show({ prevTotals: { income: 20_000, expense: 25_000, txCount: 12 } });
    const income = pill('↑ 50.0%')!;
    const expense = pill('↓ 20.0%')!;
    expect(income.textContent).toBe('↑ 50.0% เทียบเดือนก่อน');
    expect(income.className).toContain('text-emerald-400');
    expect(expense.textContent).toBe('↓ 20.0% เทียบเดือนก่อน');
    expect(expense.className).toContain('text-emerald-400'); // less spending is the good direction
    expect(income.title).toContain('ช่วงก่อนหน้า: ฿20,000.00');
  });

  it('spending more than before is the bad direction (danger)', () => {
    show({ prevTotals: { income: 30_000, expense: 10_000, txCount: 5 } });
    const expense = pill('↑ 100.0%')!;
    expect(expense.className).toContain('text-danger');
  });

  it('"ทั้งหมด" for an all-time view, which has nothing to compare with', () => {
    show({ periodLabel: 'ALL', prevTotals: { income: 1, expense: 1, txCount: 3 } });
    expect([...document.querySelectorAll('[title]')].filter(d => d.textContent === 'ทั้งหมด')).toHaveLength(3);
  });

});

describe('LimitsBoard — the single grade', () => {
  it('A when every rule holds, with the all-clear tooltip', () => {
    show();
    const grade = byText('span[title]', 'เกรด A · ดีเยี่ยม')!;
    expect(grade).not.toBeNull();
    expect(grade.title).toBe('ทุกด้านอยู่ในเกณฑ์');
    expect(text()).not.toContain('เกินเกณฑ์ [');
  });

  it('lists the breached rules by name and costs one grade step each', () => {
    show({ rentPercentage: 40, subscriptionPctOfIncome: 6 }); // rent > 30%, subscriptions > 5%
    expect(text()).toContain('เกินเกณฑ์ [ ที่พัก · บริการรายเดือน ]');
    const grade = byText('span[title]', 'เกรด C · พอใช้')!;
    expect(grade).not.toBeNull();
    expect(grade.title).toBe('เกินเกณฑ์ 2 ด้าน');
  });

  it('a deficit alone costs two steps (C) and is named in the list; one more breach makes it D', () => {
    show({ totalExpense: 33_000, netCashflow: -3_000, savingsRate: -10 });
    expect(byText('span[title]', 'เกรด C · พอใช้')).not.toBeNull();
    expect(text()).toContain('ขาดดุล ]');
    remount({ totalExpense: 33_000, netCashflow: -3_000, savingsRate: -10, rentPercentage: 40 });
    expect(byText('span[title]', 'เกรด D · ต้องปรับ')).not.toBeNull();
    expect(text()).toContain('เกินเกณฑ์ [ ที่พัก · ขาดดุล ]');
  });

  it('the lifestyle share is WANT spending over income, not over expense', () => {
    show({ wantTotal: 9_500 }); // 31.7% of 30,000 — over the 30% rule
    expect(text()).toContain('เกินเกณฑ์ [ WANT ]');
    expect(row('WANT').textContent).toContain('31.7%');
  });

});

describe('LimitsBoard — the rules', () => {
  const order = () => [...document.querySelectorAll<HTMLElement>('li[data-level]')].map(li => li.getAttribute('aria-label'));

  it('ranks by share of the own ceiling, whatever the baht; what is left closes the list', () => {
    show(); // NEED 93%, WANT 67%, rent 67%, subscriptions 60%, food 60%
    expect(order()).toEqual(['NEED', 'WANT', 'ที่พัก', 'บริการรายเดือน', 'อาหาร', 'เงินเหลือ']);
    expect(row('NEED').textContent).toContain('ใกล้เพดานที่สุด');
    remount({ subscriptionPctOfIncome: 6, subscriptionTotal: 1_800 }); // 120% of its 5%
    expect(order()[0]).toBe('บริการรายเดือน');
    expect(row('บริการรายเดือน').textContent).toContain('เกินเพดานมากที่สุด');
    expect(row('บริการรายเดือน').textContent).toContain('เกิน ฿300');
  });

  it('warns only past 90% of the ceiling; below that the top rule is just the most used', () => {
    show({ needTotal: 13_500 }); // exactly 45% of 30,000 = 90% of the 50% rule
    expect(row('NEED').dataset.level).toBe('ok');
    expect(row('NEED').textContent).toContain('ใช้ไปมากสุดเทียบเพดาน');
    remount({ needTotal: 13_530 }); // 45.1%
    expect(row('NEED').dataset.level).toBe('warn');
    expect(row('NEED').textContent).toContain('ใกล้เพดานที่สุด');
  });

  it('names no closest rule when nothing was spent', () => {
    show({ totalExpense: 0, netCashflow: 30_000, savingsRate: 100, needTotal: 0, wantTotal: 0, rentPercentage: 0, rentTotal: 0, subscriptionPctOfIncome: 0, subscriptionTotal: 0, foodPercentage: 0, foodTotal: 0 });
    expect(text()).not.toMatch(/ใกล้เพดานที่สุด|ใช้ไปมากสุดเทียบเพดาน/);
    expect(order()).toHaveLength(6);
  });

  it('rent: the share, the rule and what the rule allows in baht; over only past 30%', () => {
    show();
    expect(row('ที่พัก').textContent).toContain('20.0%');
    expect(row('ที่พัก').textContent).toContain('ไม่เกิน 30% ของรายรับ');
    expect(row('ที่พัก').textContent).toContain('เหลือ ฿3,000'); // 30% of 30,000 less 6,000
    remount({ rentPercentage: 30 }); // exactly at the limit
    expect(overBadges()).toBe(0);
    expect(byText('span[title]', 'เกรด A · ดีเยี่ยม')).not.toBeNull();
    remount({ rentPercentage: 40 });
    expect(level('ที่พัก')).toBe('over');
    expect(overBadges()).toBe(1);
  });

  it('NEED and WANT are shares of income, against 50% and 30%', () => {
    show(); // 14,000 and 6,000 of 30,000
    expect(row('NEED').textContent).toContain('46.7%');
    expect(row('NEED').textContent).toContain('เหลือ ฿1,000');
    expect(row('WANT').textContent).toContain('20.0%');
    expect(row('WANT').textContent).toContain('เหลือ ฿3,000'); // 30% of 30,000 less 6,000
    remount({ wantTotal: 10_000 });
    expect(row('WANT').textContent).toContain('เกิน ฿1,000');
    expect(level('WANT')).toBe('over');
  });

  it('what is left is a floor: under 20% it has not reached the target, past it is fine', () => {
    show();
    expect(row('เงินเหลือ').textContent).toContain('33.3%');
    expect(row('เงินเหลือ').textContent).not.toContain('ยังไม่ถึง');
    remount({ savingsRate: 5, netCashflow: 1_500 });
    expect(row('เงินเหลือ').textContent).toContain('ยังไม่ถึง');
    expect(level('เงินเหลือ')).toBe('warn');
  });

  it('with no income the income rules say so, and never count as breached', () => {
    show({ totalIncome: 0, netCashflow: -20_000, savingsRate: 0, rentPercentage: 40, wantTotal: 9_000, subscriptionPercentage: 1 });
    for (const r of ['ที่พัก', 'WANT', 'NEED', 'เงินเหลือ']) expect(row(r).textContent).toContain('ไม่มีรายรับให้เทียบ');
    expect(row('ที่พัก').textContent).not.toContain('40.0%');
    expect(text()).toContain('เกินเกณฑ์ [ ขาดดุล ]');
  });

  it('near the rule (past 90% of it) warns without counting as a breach', () => {
    show({ needTotal: 9_000, subscriptionPctOfIncome: 4.6 }); // over 4.5% (90% of 5%) but not over 5%
    expect(nearBadges()).toBe(1);
    expect(level('บริการรายเดือน')).toBe('warn');
    expect(overBadges()).toBe(0);
    expect(byText('span[title]', 'เกรด A · ดีเยี่ยม')).not.toBeNull();
  });

  it('subscriptions: against income (limit 5%) when there is income, against expense (limit 8%) when there is not', () => {
    show({ subscriptionPctOfIncome: 3 });
    expect(row('บริการรายเดือน').textContent).toContain('3.0%');
    expect(row('บริการรายเดือน').textContent).toContain('ไม่เกิน 5% ของรายรับ');
    remount({ totalIncome: 0, netCashflow: -20_000, savingsRate: 0, subscriptionPercentage: 9 });
    expect(row('บริการรายเดือน').textContent).toContain('9.0%');
    expect(row('บริการรายเดือน').textContent).toContain('ไม่เกิน 8% ของรายจ่าย');
    expect(overBadges()).toBe(1);
  });

  it('food: share of expense, against the 25% rule', () => {
    show();
    expect(row('อาหาร').textContent).toContain('15.0%');
    expect(row('อาหาร').textContent).toContain('ไม่เกิน 25% ของรายจ่าย');
    remount({ foodPercentage: 30 });
    expect(overBadges()).toBe(1);
  });
});

describe('DailyHabits — what a day costs', () => {
  it('leaves rent out of the average and gives the rent-inclusive figure its own line', () => {
    show();
    expect(panel('ทุกอย่าง ไม่รวมที่พัก')).toContain('฿466.67');
    expect(panel('ทุกอย่าง ไม่รวมที่พัก')).toContain('วันทำงาน฿700วันหยุด฿600');
    expect(panel('เฉพาะอาหาร')).toContain('วันทำงาน฿150วันหยุด฿100');
    expect(panel('Daily Spending Stats')).toContain('รวมค่าที่พัก฿666.67/วัน');
    remount({ livingDailyAvg: 666.67 }); // rent is in the period but not due yet
    expect(panel('Daily Spending Stats')).toContain('ยังไม่ถึงกำหนดจ่าย');
    remount({ rentTotal: 0, livingDailyAvg: 0 });
    expect(panel('ทุกอย่าง')).toContain('฿666.67');
  });

  it('no-spend days and small spends; the cheapest day stands in when no day was free', () => {
    const pulse = { noSpendDays: 3, longestNoSpendRun: 2, pastDays: 10, smallCount: 12, smallAmount: 600, habitTotal: 4_000, lowestDay: { date: '2026-09-01', amount: 0 } };
    show({ habitPulse: pulse });
    expect(panel('Daily Spending Stats')).toContain('วันไม่ใช้เงินติดกันนานสุด 2 วัน3 วัน');
    expect(panel('Daily Spending Stats')).toContain('12 รายการ · 15%฿600.00');
    remount({ habitPulse: { ...pulse, noSpendDays: 0, longestNoSpendRun: 0, lowestDay: { date: '2026-09-06', amount: 45 } } });
    expect(panel('Daily Spending Stats')).toMatch(/วันที่ใช้น้อยสุด\D+6 ก\.ย\.\D*฿45\.00/);
    remount({ habitPulse: { ...pulse, pastDays: 0 } }); // not started
    expect(panel('Daily Spending Stats')).not.toContain('ยอดเล็ก');
  });
});

describe('Headline — does the money last to the end of the month', () => {
  // Day 15 of 30: ฿10,000 spent, ฿3,000 of bills to come, ฿200 a day → ฿16,000 of ฿21,000.
  const details = {
    remainingDays: 15, spentSoFar: 10_000, actualDailyVariableAvg: 200, maxAllowedExpense: 21_000,
    pendingFixedItems: [], estimatedIncome: 0, safeToSpendForTarget: 253,
  } as unknown as ForecastingDetails;
  const check = (over: Partial<SummaryAnalytics> = {}, d: Partial<ForecastingDetails> = {}) =>
    mountNode(<Headline analytics={withData({ showForecasting: true, projectedExpense: 16_000, safeToSpend: 533, forecastingDetails: { ...details, ...d }, ...over })} />);

  it('gives no verdict outside the current month', () => {
    check({ showForecasting: false });
    expect(q('#month-end-pace')).toBeNull();
    expect(text()).not.toContain('ใช้แบบนี้');
  });

  it('answers yes, and its parts add up to the forecast', () => {
    check();
    const t = text();
    expect(t).toContain('เหลือ ฿5,000.00 (24%)');
    expect(t).toContain('จ่ายทั้งเดือน ฿16,000');
    expect(t).toContain('จ่ายแล้ว ฿10,000');
    expect(t).toContain('บิลและแผนที่รออยู่ ฿3,000');
    expect(t).toContain('ใช้รายวันอีก 15 วัน ฿3,000');
    expect(t).not.toContain('ไม่พอ');
  });

  it('a trial amount changes only the daily part: under the 20% target warns, past income says no', () => {
    check();
    type(q('#month-end-pace'), '300'); // +100 × 15 days
    expect(text()).toContain('พอ แต่เหลือน้อย');
    expect(text()).toContain('เหลือ ฿3,500.00');
    expect(text()).toContain('บิลและแผนที่รออยู่ ฿3,000');
    type(q('#month-end-pace'), '1000'); // +800 × 15 days
    expect(text()).toContain('ไม่พอ');
    expect(text()).toContain('ขาด ฿7,000.00');
    act(() => byText('button', 'ใช้จริง ฿200')!.click());
    expect(text()).toContain('เหลือ ฿5,000.00');
  });

  it('an emptied field falls back to the real pace', () => {
    check();
    type(q('#month-end-pace'), '');
    expect(text()).toContain('เหลือ ฿5,000.00');
  });

  it('without income it gives no verdict', () => {
    check({}, { maxAllowedExpense: 0 });
    expect(text()).toContain('ยังไม่มีรายรับ');
    expect(text()).not.toMatch(/ไม่พอ|NaN|Infinity/);
  });

  it('says when part of the income or the bills is only expected', () => {
    check({}, { estimatedIncome: 5_000, pendingFixedItems: [{ name: 'ค่าเช่า', amount: 3_000 }] });
    expect(text()).toContain('ยังไม่ลง คาดจากเดือนก่อน ฿5,000');
    expect(q('[title*="ค่าเช่า"]')).not.toBeNull();
  });

  it('a pay cycle is called รอบ, and the last day has nothing left to try', () => {
    check({ filterPeriod: 'cycle:2026-09' }, { remainingDays: 0 });
    expect(text()).toContain('ใช้แบบนี้ สิ้นรอบ');
    expect(text()).toContain('วันสุดท้ายของรอบแล้ว');
    expect(q('#month-end-pace')).toBeNull();
  });
});
