// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { click } from '@/test-utils/dom';
import { cycleLabel, cycleRangeLabel } from '@/utils/payCycle';
import { DAY_TYPES, cat, grp, tx } from './fixtures';
import type { CalendarViewProps } from '../index';

const h = vi.hoisted(() => ({ modal: null as null | Record<string, any> }));
vi.mock('@/components/modals/DayDetailModal/index', () => ({
  default: (p: Record<string, any>) => { h.modal = p; return <div data-testid="day-modal">{p.dateStr}</div>; },
}));

import CalendarView from '../index';

let root: Root | null = null;
let container: HTMLElement | null = null;

const GROUPS = [
  grp('g_inc', { name: 'รายรับหลัก', type: 'income', allocation_type: null, order_index: 0 }),
  grp('g_need', { name: 'บ้าน', allocation_type: 'need', order_index: 1, color: '#0000AA' }),
  grp('g_want', { name: 'บันเทิง', allocation_type: 'want', order_index: 2 }),
  grp('g_sav', { name: 'ลงทุน', type: 'savings', allocation_type: 'savings', order_index: 3 }),
];
const CATS = [
  cat('c_sal', { name: 'เงินเดือน', type: 'income', cashflowGroup: 'g_inc' }),
  cat('c_rent', { name: 'ค่าเช่า', cashflowGroup: 'g_need', order_index: 1 }),
  cat('c_elec', { name: 'ค่าไฟ', cashflowGroup: 'g_need', order_index: 2 }),
  cat('c_fun', { name: 'หนัง', cashflowGroup: 'g_want' }),
  cat('c_gold', { name: 'ทอง', type: 'savings', cashflowGroup: 'g_sav' }),
];
const TXS = [
  tx('t_sal', '2026-11-25', 30000, { category_id: 'c_sal', description: 'เงินเดือน' }),
  tx('t_rent', '2026-11-01', 6000, { category_id: 'c_rent', description: 'ค่าห้อง' }),
  tx('t_elec', '2026-11-03', 900, { category_id: 'c_elec', description: 'ไฟ' }),
  tx('t_fun', '2026-11-03', 300, { category_id: 'c_fun', description: 'ดูหนัง' }),
  tx('t_gold', '2026-11-05', 2000, { category_id: 'c_gold', description: 'ซื้อทอง' }),
  tx('t_old', '2026-10-30', 999, { category_id: 'c_fun', description: 'เดือนก่อน' }),
];

const props = (over: Partial<CalendarViewProps> = {}): CalendarViewProps => ({
  transactions: TXS,
  filterPeriod: '2026-11',
  setFilterPeriod: vi.fn(),
  categories: CATS,
  cashflowGroups: GROUPS,
  dayTypes: {},
  handleDayTypeChange: vi.fn(),
  dayTypeConfig: DAY_TYPES,
  isLoading: false,
  ...over,
});

const mount = (p: CalendarViewProps) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<CalendarView {...p} />));
  return p;
};
const text = () => container!.textContent ?? '';
/** An amount of the summary block under the legend: expense, net (leftover) or invested. */
const summary = (key: string) => container!.querySelector(`[data-summary="${key}"] [data-amount]`)?.textContent;
/** A category row of the right-hand legend (a button: it hides / shows the category in the calendar). */
const chip = (name: string) => [...container!.querySelectorAll<HTMLButtonElement>('button[data-cat-row]')]
  .find(b => b.querySelector('[data-cat-name]')?.textContent === name)!;
const btnLabel = (l: string) => container!.querySelector<HTMLButtonElement>(`button[aria-label="${l}"]`)!;
const sectionHead = (label: string) => [...container!.querySelectorAll<HTMLButtonElement>('[data-section-head]')]
  .find(b => b.firstElementChild!.textContent?.trim() === label)!;
const allocRow = (label: string) => sectionHead(label).lastElementChild!.textContent;
/** Rows under a section, "name฿amount" (the leftover "เงินเก็บ" row included). */
const breakdown = (label: string) => [...sectionHead(label).closest('[data-section]')!.querySelectorAll('[data-cat-row]')].map(r => r.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 9, 12));
  localStorage.clear();
  h.modal = null;
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  document.body.innerHTML = '';
  root = null; container = null;
  vi.useRealTimers();
});

describe('CalendarView period', () => {

  it('a pay cycle draws 25 → 24 with the cycle name and span', () => {
    mount(props({ filterPeriod: 'cycle:2026-10' }));
    expect(container!.querySelector('h2')!.textContent).toBe(`${cycleLabel('2026-10')} · ${cycleRangeLabel('2026-10')}`);
    expect(btnLabel('ดูรายละเอียดวันที่ 25 ต.ค.')).not.toBeNull();
    expect(btnLabel('ดูรายละเอียดวันที่ 1 พ.ย.')).not.toBeNull();
    expect(text()).toContain('31 วัน');
    // 30 Oct is inside this cycle; 25 Nov is not
    expect(summary('expense')).toBe('฿8,199.00');
    expect(allocRow('รายรับ')).toBe('฿0.00');
  });

  it('several months: one card each with its own expense, the summary adds them up, a card opens its month', () => {
    const p = mount(props({ filterPeriod: '2026-10,2026-11' }));
    const card = (key: string) => container!.querySelector(`[data-unit="${key}"]`)!;
    expect(card('2026-10').textContent).toContain('฿999');
    expect(card('2026-11').textContent).toContain('฿7,200');
    expect(summary('expense')).toBe('฿8,199.00');
    expect(summary('invested')).toBe('฿2,000.00');
    click(card('2026-10').querySelector('button')!);
    expect(p.setFilterPeriod).toHaveBeenCalledWith('2026-10');
  });

});

describe('CalendarView strip', () => {
  const months = ['2026-08', '2026-09', '2026-10', '2026-11'];
  const rows = [...TXS, tx('t_aug', '2026-08-05', 100, { category_id: 'c_fun' }), tx('t_sep', '2026-09-05', 200, { category_id: 'c_fun' })];
  const radio = (label: string) => [...container!.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find(b => b.textContent === label);

  it('is offered from 4 months, and is remembered', () => {
    mount(props({ transactions: rows, filterPeriod: months.slice(1).join(',') }));
    expect(radio('แถบ')).toBeUndefined();
    act(() => root!.unmount());
    mount(props({ transactions: rows, filterPeriod: months.join(',') }));
    expect(container!.querySelector('[data-year-strip]')).toBeNull();
    click(radio('แถบ')!);
    expect(container!.querySelector('[data-year-strip]')).not.toBeNull();
    act(() => root!.unmount());
    mount(props({ transactions: rows, filterPeriod: months.join(',') }));
    expect(container!.querySelector('[data-year-strip]')).not.toBeNull();
  });

  it('shows each day and month total, switches to day types, opens a day and a month', () => {
    localStorage.setItem('shark_calendar_layout', 'strip');
    const cashflowGroups = GROUPS.map(g => (g.id === 'g_need' ? { ...g, name: 'ที่พัก' } : g));
    const p = mount(props({ transactions: rows, filterPeriod: months.join(','), cashflowGroups }));
    const day = (iso: string) => container!.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`)!;
    const unit = (key: string) => container!.querySelector(`[data-unit="${key}"]`)!;
    expect(day('2026-11-03').getAttribute('aria-label')).toContain('฿1,200.00');
    expect(day('2026-11-05').getAttribute('aria-label')).toContain('฿0.00'); // invested, not spent
    expect(unit('2026-11').textContent).toContain('7,200');
    expect(unit('total').textContent).toContain('8,499');
    // the rent group's rows (rent 6,000 on 1 Nov, electricity 900 on 3 Nov) are bills: in the levels, not in the heavy days
    const heavy = () => [...container!.querySelectorAll<HTMLElement>('[data-heavy-day]')].map(b => b.dataset.heavyDay);
    expect(heavy()).toEqual(['2026-10-30', '2026-11-03', '2026-09-05', '2026-08-05']);
    expect(container!.querySelector('[data-level="4"]')!.textContent).toContain('6,000');
    click(radio('ชนิดวัน')!);
    expect(container!.querySelector('[data-spend-levels], [data-heavy-days], [data-weekday]')).toBeNull();
    expect(day('2026-11-03').getAttribute('aria-label')).toContain('ทำงาน');
    click(unit('2026-11').querySelector('button')!);
    expect(p.setFilterPeriod).toHaveBeenCalledWith('2026-11');
    click(day('2026-11-03'));
    expect(container!.querySelector('[data-testid="day-modal"]')!.textContent).toBe('2026-11-03');
  });
});

describe('CalendarView totals', () => {
  it('income, expense without savings, balance and invested', () => {
    mount(props());
    expect(allocRow('รายรับ')).toBe('฿30,000.00');
    expect(summary('expense')).toBe('฿7,200.00');
    expect(summary('net')).toBe('฿22,800.00');
    expect(summary('invested')).toBe('฿2,000.00');
  });

  it('rows dated after today are split out as plan, in the summary and in their cell', () => {
    // today is 9 Nov: the salary of the 25th and one bill are still to come
    mount(props({ transactions: [...TXS, tx('t_next', '2026-11-20', 500.25, { category_id: 'c_elec', description: 'ไฟหน้า' })] }));
    const line = (key: string) => container!.querySelector(`[data-summary="${key}"]`)?.textContent;
    expect(summary('expense')).toBe('฿7,700.25');
    expect(line('expense-plan')).toBe('จ่ายแล้ว ฿7,200.00 · แผน ฿500.25');
    expect(line('net-now')).toBe('ถึงวันนี้ −฿7,200.00');
    expect(btnLabel('ดูรายละเอียดวันที่ 20').closest('.group')!.textContent).toContain('แผน฿500.25');
    expect(btnLabel('ดูรายละเอียดวันที่ 3').closest('.group')!.textContent).not.toContain('แผน');
  });

  it('a past month has no plan lines', () => {
    mount(props({ filterPeriod: '2026-10' }));
    expect(summary('expense')).toBe('฿999.00');
    expect(container!.querySelector('[data-summary="expense-plan"], [data-summary="net-now"]')).toBeNull();
  });

  it('rows outside the month are ignored; rows without a date too', () => {
    mount(props({ transactions: [...TXS, tx('nodate', '', 50, { category_id: 'c_fun' })] }));
    expect(text()).not.toContain('เดือนก่อน');
    expect(summary('expense')).toBe('฿7,200.00');
  });

  it('string amounts are parsed; garbage counts as 0', () => {
    mount(props({ transactions: [
      tx('a', '2026-11-02', '150.5' as unknown as number, { category_id: 'c_fun' }),
      tx('b', '2026-11-02', 'x' as unknown as number, { category_id: 'c_fun' }),
    ] }));
    expect(summary('expense')).toBe('฿150.50');
    expect(chip('หนัง').textContent).toContain('฿150.50');
  });

  it('the busiest day (expenses only) feeds the footer; items sort by amount', () => {
    mount(props());
    expect(text()).toContain('(สูงสุด ฿6,000.00)');
    const cell3 = btnLabel('ดูรายละเอียดวันที่ 3').closest('.group')!;
    const rows = [...cell3.querySelectorAll('[title]')].filter(e => (e as HTMLElement).title.includes(' — ')).map(e => (e as HTMLElement).title);
    expect(rows).toEqual(['ไฟ — ฿900.00', 'ดูหนัง — ฿300.00']);
  });

  it('income rows on one day sort by amount too', () => {
    mount(props({ transactions: [
      tx('i1', '2026-11-25', 100, { category_id: 'c_sal', description: 'เล็ก' }),
      tx('i2', '2026-11-25', 900, { category_id: 'c_sal', description: 'ใหญ่' }),
    ] }));
    const cell = btnLabel('ดูรายละเอียดวันที่ 25').closest('.group')!;
    expect(cell.textContent).toContain('ใหญ่');
    expect(cell.textContent).not.toContain('เล็ก');
  });

  it('an income category whose group is gone still counts as income', () => {
    const cats = [cat('i', { name: 'โบนัส', type: 'income', cashflowGroup: null })];
    mount(props({ categories: cats, transactions: [tx('b', '2026-11-02', 500, { category_id: 'i' })] }));
    expect(allocRow('รายรับ')).toBe('฿500.00');
    expect(summary('expense')).toBe('฿0.00');
  });

  it('hiding a row whose category was deleted removes it from the totals', () => {
    mount(props({ transactions: [TXS[1], tx('ghost', '2026-11-02', 70, { category: 'หมวดที่ลบแล้ว' })] }));
    expect(summary('expense')).toBe('฿6,070.00');
    click(chip('หมวดที่ลบแล้ว'));
    expect(summary('expense')).toBe('฿6,000.00');
  });

  it('a category found by name when the row has no id', () => {
    mount(props({ transactions: [tx('a', '2026-11-02', 40, { category: 'ค่าไฟ' })] }));
    expect(chip('ค่าไฟ').textContent).toContain('฿40.00');
    expect(allocRow('NEED')).toBe('฿40.00 (100%)');
  });
});

describe('CalendarView legend', () => {

  it('rows whose category is gone still get a row, under the section their group type puts them in', () => {
    const cats = [
      cat('i', { name: 'โบนัส', type: 'income', cashflowGroup: null }),
      cat('s', { name: 'ออมเล่น', type: 'savings', cashflowGroup: 'uncategorized' }),
      cat('e', { name: 'จิปาถะ', cashflowGroup: null }),
    ];
    const txs = [
      ...cats.map(c => tx(c.id, '2026-11-02', 10, { category_id: c.id })),
      tx('ghost', '2026-11-02', 7, { category: 'หมวดที่ลบแล้ว' }),
      tx('nocat', '2026-11-02', 3, {}),
    ];
    mount(props({ categories: cats, transactions: txs }));
    expect(breakdown('รายรับ')).toEqual(['โบนัส฿10.00']);
    expect(breakdown('WANT')).toEqual(['จิปาถะ฿10.00', 'หมวดที่ลบแล้ว฿7.00', 'อื่นๆ฿3.00']);
    expect(chip('ออมเล่น').textContent).toContain('฿10.00');
  });

  // หมวดที่ประเภทของตัวเองไม่ตรงกับกลุ่ม (กลุ่มชนะ) ต้องอยู่แถวเดียว ไม่แตกเป็นสองแถวที่ key ซ้ำกัน

});

describe('CalendarView hiding categories', () => {
  it('a hidden category leaves the totals and cells but keeps its legend amount', () => {
    mount(props());
    click(chip('ค่าเช่า'));
    expect(summary('expense')).toBe('฿1,200.00');
    expect(summary('net')).toBe('฿28,800.00');
    expect(text()).toContain('ซ่อน 1 หมวดหมู่');
    expect(container!.querySelector('[data-summary="hidden"]')!.textContent).toBe('ยอดนี้ไม่รวม 1 หมวดที่ซ่อน');
    expect(chip('ค่าเช่า').getAttribute('aria-pressed')).toBe('false');
    expect(chip('ค่าเช่า').textContent).toContain('฿6,000.00');
    expect(btnLabel('ดูรายละเอียดวันที่ 1').closest('.group')!.textContent).not.toContain('ค่าห้อง');
    expect(allocRow('NEED')).toBe('฿900.00 (3%)');
  });

  it('a section header hides every category under it, and shows them again', () => {
    mount(props());
    click(sectionHead('NEED'));
    expect(chip('ค่าเช่า').getAttribute('aria-pressed')).toBe('false');
    expect(chip('ค่าไฟ').getAttribute('aria-pressed')).toBe('false');
    expect(chip('หนัง').getAttribute('aria-pressed')).toBe('true');
    expect(allocRow('NEED')).toBe('฿0.00 (0%)');
    expect(text()).toContain('ซ่อน 2 หมวดหมู่');
    click(sectionHead('NEED'));
    expect(chip('ค่าเช่า').getAttribute('aria-pressed')).toBe('true');
    expect(text()).not.toContain('ซ่อน');
  });

  it('a category split over NEED and WANT hides only the part whose row was clicked', () => {
    mount(props({ transactions: [...TXS, tx('x', '2026-11-04', 300, { category_id: 'c_rent', allocation_type: 'want' })] }));
    const wantRent = [...sectionHead('WANT').closest('[data-section]')!.querySelectorAll<HTMLButtonElement>('button[data-cat-row]')]
      .find(b => b.querySelector('[data-cat-name]')!.textContent === 'ค่าเช่า')!;
    const needBefore = allocRow('NEED')!.split(' ')[0];
    click(wantRent);
    expect(allocRow('NEED')!.split(' ')[0]).toBe(needBefore);
    expect(allocRow('WANT')!.split(' ')[0]).toBe('฿300.00');
    expect(breakdown('WANT')).toEqual(['ค่าเช่า฿300.00', 'หนัง฿300.00']);
    expect(chip('ค่าเช่า').getAttribute('aria-pressed')).toBe('true'); // the NEED row
    expect(summary('expense')).toBe('฿7,200.00');
  });

  it('clicking again shows it; "แสดงทั้งหมด" clears every hidden one', () => {
    mount(props());
    click(chip('ค่าเช่า'));
    click(chip('ค่าเช่า'));
    expect(summary('expense')).toBe('฿7,200.00');
    click(chip('ค่าเช่า'));
    click(chip('หนัง'));
    expect(text()).toContain('ซ่อน 2 หมวดหมู่');
    click([...container!.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === 'แสดงทั้งหมด'));
    expect(text()).not.toContain('ซ่อน');
    expect(summary('expense')).toBe('฿7,200.00');
  });

  it('hiding income or savings changes those totals too', () => {
    mount(props());
    click(chip('ทอง'));
    expect(summary('invested')).toBeUndefined();
    click(chip('เงินเดือน'));
    expect(allocRow('รายรับ')).toBe('฿0.00');
    expect(summary('net')).toBe('−฿7,200.00');
  });
});

describe('CalendarView allocation (จำเป็น + ตามใจ + เงินเหลือ)', () => {
  it('need/want from the group, leftover = income − expense, % of income', () => {
    mount(props());
    expect(allocRow('NEED')).toBe('฿6,900.00 (23%)');
    expect(allocRow('WANT')).toBe('฿300.00 (1%)');
    expect(allocRow('SAVE')).toBe('฿22,800.00 (76%)');
    expect(sectionHead('NEED').getAttribute('title')).toContain('สัดส่วนของรายรับ');
  });

  it('a row-level allocation overrides the group', () => {
    mount(props({ transactions: [TXS[0], tx('x', '2026-11-02', 300, { category_id: 'c_rent', allocation_type: 'want' })] }));
    expect(allocRow('WANT')).toBe('฿300.00 (1%)');
    expect(allocRow('NEED')).toBe('฿0.00 (0%)');
  });

  it('no group, or a group without an allocation, counts as ตามใจ', () => {
    const groups = [...GROUPS, grp('g_plain', { allocation_type: null })];
    const cats = [cat('a', { cashflowGroup: null }), cat('b', { cashflowGroup: 'g_plain' })];
    mount(props({ categories: cats, cashflowGroups: groups, transactions: [tx('1', '2026-11-02', 10, { category_id: 'a' }), tx('2', '2026-11-02', 30, { category_id: 'b' })] }));
    expect(allocRow('WANT')).toBe('฿40.00 (100%)');
    expect(allocRow('NEED')).toBe('฿0.00 (0%)');
  });

  it('percentages round half up', () => {
    mount(props({ transactions: [tx('i', '2026-11-25', 1000, { category_id: 'c_sal' }), tx('r', '2026-11-01', 125, { category_id: 'c_rent' })] }));
    expect(allocRow('NEED')).toBe('฿125.00 (13%)');
  });

  it('breakdown: invested rows plus what is still unused, under SAVE', () => {
    mount(props());
    expect(breakdown('SAVE')).toEqual(['เงินเก็บ฿20,800.00', 'ทอง฿2,000.00']);
    expect(breakdown('NEED')).toEqual(['ค่าเช่า฿6,000.00', 'ค่าไฟ฿900.00']);
    expect(breakdown('WANT')).toEqual(['หนัง฿300.00']);
  });

  it('investing more than what is left (old money) keeps the rows, with a note why they add up to more', () => {
    mount(props({ transactions: [tx('i', '2026-11-25', 1000, { category_id: 'c_sal' }), tx('g', '2026-11-05', 5000, { category_id: 'c_gold' })] }));
    expect(allocRow('SAVE')).toBe('฿1,000.00 (100%)');
    expect(breakdown('SAVE')).toEqual(['ทอง฿5,000.00']);
    expect(text()).toContain('ลงทุนมากกว่าเงินเหลือเดือนนี้');
  });

  it('investing exactly what is left lists it without an "unused" row', () => {
    mount(props({ transactions: [tx('i', '2026-11-25', 1000, { category_id: 'c_sal' }), tx('g', '2026-11-05', 1000, { category_id: 'c_gold' })] }));
    expect(breakdown('SAVE')).toEqual(['ทอง฿1,000.00']);
  });

  it('a deficit: no leftover, % of expenses', () => {
    mount(props({ transactions: [tx('i', '2026-11-25', 100, { category_id: 'c_sal' }), tx('r', '2026-11-01', 300, { category_id: 'c_rent' }), tx('f', '2026-11-01', 100, { category_id: 'c_fun' })] }));
    expect(allocRow('SAVE')).toBe('฿0.00 (0%)');
    expect(allocRow('NEED')).toBe('฿300.00 (75%)');
    expect(allocRow('WANT')).toBe('฿100.00 (25%)');
    expect(sectionHead('NEED').getAttribute('title')).toContain('สัดส่วนของรายจ่าย');
  });

  it('income only: everything is leftover', () => {
    mount(props({ transactions: [TXS[0]] }));
    expect(allocRow('SAVE')).toBe('฿30,000.00 (100%)');
    expect(allocRow('NEED')).toBe('฿0.00 (0%)');
  });

  it('only savings rows: nothing to split, all 0%', () => {
    mount(props({ transactions: [TXS[4]] }));
    expect(allocRow('NEED')).toBe('฿0.00 (0%)');
    expect(allocRow('SAVE')).toBe('฿0.00 (0%)');
    expect(container!.querySelector('[title^="จำเป็น:"]')).toBeNull();
  });

});

describe('CalendarView keyboard', () => {
  const key = (k: string) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); });
  const at = () => (document.activeElement as HTMLElement).dataset.day;

  it('one tab stop (today); arrows, Home and End move it and stop at the ends of the month', () => {
    mount(props());
    const stops = () => [...container!.querySelectorAll<HTMLElement>('[data-day]')].filter(b => b.tabIndex === 0).map(b => b.dataset.day);
    expect(stops()).toEqual(['2026-11-09']);
    act(() => btnLabel('ดูรายละเอียดวันที่ 9').focus());
    key('ArrowRight'); expect(at()).toBe('2026-11-10');
    key('ArrowDown'); expect(at()).toBe('2026-11-17');
    expect(stops()).toEqual(['2026-11-17']);
    key('Home'); expect(at()).toBe('2026-11-15');
    key('End'); expect(at()).toBe('2026-11-21');
    key('ArrowDown'); key('ArrowDown'); expect(at()).toBe('2026-11-28'); // no 5 Dec in this grid
    key('ArrowRight'); key('End'); expect(at()).toBe('2026-11-30');
  });
});

describe('CalendarView day modal', () => {
  it('opens on a day click and wires its callbacks', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const del = vi.fn();
    const noteFn = vi.fn();
    const p = mount(props({ onSaveTransaction: save, handleDeleteTransaction: del, handleDayNoteChange: noteFn, dayNotes: {} }));
    expect(h.modal).toBeNull();
    click(btnLabel('ดูรายละเอียดวันที่ 12'));
    expect(container!.querySelector('[data-testid="day-modal"]')!.textContent).toBe('2026-11-12');
    expect(h.modal!.transactions).toBe(p.transactions);
    expect(h.modal!.dayTypeConfig).toBe(DAY_TYPES);
    expect(h.modal!.handleDayNoteChange).toBe(noteFn);
    expect(h.modal!.frequentItems).toEqual([]);
    await act(async () => { await h.modal!.onSave({ date: '2026-11-12', amount: 1 }); });
    expect(save).toHaveBeenCalledWith({ date: '2026-11-12', amount: 1 });
    h.modal!.onDelete('t1');
    expect(del).toHaveBeenCalledWith('t1');
    act(() => h.modal!.onDateChange('2026-11-13'));
    expect(container!.querySelector('[data-testid="day-modal"]')!.textContent).toBe('2026-11-13');
    act(() => h.modal!.onClose());
    expect(container!.querySelector('[data-testid="day-modal"]')).toBeNull();
  });

  it('read-only callers: save and delete are no-ops', async () => {
    mount(props());
    click(btnLabel('ดูรายละเอียดวันที่ 12'));
    await act(async () => { await h.modal!.onSave({ date: '2026-11-12', amount: 1 }); });
    expect(() => h.modal!.onDelete('x')).not.toThrow();
  });
});
