// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import KakeiboView from '../index';
import MonthReflection, { parseReflections } from '../MonthReflection';
import useJsonSetting from '@/hooks/useJsonSetting';
import { flush, q } from '@/test-utils/dom';
import type { CashflowGroup, Category } from '@/types';

// The real view and its hooks run (useBudgets / useJsonSetting included). Replaced: the two contexts it reads,
// the API layer (settings = an in-memory store) and the doughnut canvas.
const h = vi.hoisted(() => ({
  period: 'cycle:2026-09',
  setPeriod: vi.fn(),
  transactions: [] as unknown[],
  groups: [] as CashflowGroup[],
  categories: [] as Category[],
  store: {} as Record<string, unknown>,
  save: vi.fn(),
  filters: { clearFilters: vi.fn(), setAdvancedFilterCategory: vi.fn(), setAdvancedFilterGroup: vi.fn(), setAllocationFilter: vi.fn(), setSearchQuery: vi.fn() },
  setActiveTab: vi.fn(),
}));
vi.mock('@/context/AppDataContext', () => ({ useAppData: () => ({ transactions: h.transactions, categories: h.categories, cashflowGroups: h.groups, dayTypes: {}, dayTypeConfig: [] }) }));
vi.mock('@/context/AppFilterContext', () => ({ useAppFilter: () => ({ filterPeriod: h.period, setFilterPeriod: h.setPeriod, getFilterLabel: (p: string) => p, ...h.filters }) }));
vi.mock('@/context/AppUIContext', () => ({ useAppUI: () => ({ setActiveTab: h.setActiveTab }) }));
vi.mock('@/services/api', () => ({
  settingsService: { getAll: () => Promise.resolve({ ...h.store }), save: (...a: unknown[]) => h.save(...a) },
}));
vi.mock('react-chartjs-2', () => ({ Doughnut: () => null }));

h.groups = [
  { id: 'g-inc', name: 'เงินเดือน', type: 'income', allocation_type: null, order_index: 1 },
  { id: 'g-rent', name: 'ค่าหอ/ที่พัก', type: 'expense', allocation_type: 'need', order_index: 2 },
  { id: 'g-food', name: 'ค่ากิน', type: 'expense', allocation_type: 'need', order_index: 3 },
  { id: 'g-misc', name: 'ค่าใช้จ่ายจิปาถะ', type: 'expense', allocation_type: 'want', order_index: 4 },
];
h.categories = [
  { id: 'c-sal', name: 'เงินเดือน', type: 'income', order_index: 1, cashflow_group_id: 'g-inc' },
  { id: 'c-rent', name: 'ค่าหอพัก', type: 'expense', order_index: 2, cashflow_group_id: 'g-rent' },
  { id: 'c-food', name: 'อาหาร', type: 'expense', order_index: 3, cashflow_group_id: 'g-food' },
  { id: 'c-shop', name: 'ช้อปปิ้ง', type: 'expense', order_index: 4, cashflow_group_id: 'g-misc' },
];
const GROUP_TYPE: Record<string, string> = { 'c-sal': 'income', 'c-rent': 'expense', 'c-food': 'expense', 'c-shop': 'expense' };
const row = (date: string, category_id: string, amount: number, allocation_type: string | null = null) =>
  ({ id: `${date}-${category_id}-${amount}`, date, category_id, category: category_id, description: '', amount, group_type: GROUP_TYPE[category_id], allocation_type });

// Cycle 25 Sep – 24 Oct 2026, today = 14 Oct. Rows after today are plan.
h.transactions = [
  row('2026-09-25', 'c-sal', 25_000),
  row('2026-09-30', 'c-rent', 4_500, 'need'), // Fix Cost (rent group)
  row('2026-10-01', 'c-food', 1_000, 'need'),
  row('2026-10-20', 'c-food', 2_500, 'need'), // plan: food 1,000 actual + 2,500 plan > 3,000 budget
  row('2026-10-05', 'c-shop', 1_100, 'want'), // misc 110% of its 1,000 budget → warn, not danger
  row('2026-10-20', 'c-shop', 13_000, 'want'), // plan: drags the cycle below the 20% goal, still positive
];
h.store = { group_budgets: { 'g-food': 300_000, 'g-misc': 100_000 } };

let root: Root | null = null;
let container: HTMLElement | null = null;
async function mount(node: React.ReactNode) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(node));
  await flush(); await flush();
}
const section = (label: string) => q(`section[aria-label="${label}"]`)!;
const hasClass = (el: Element, cls: string) => el.classList.contains(cls) || !!el.querySelector(`.${cls}`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 14, 12));
  h.save.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null; container = null;
  vi.useRealTimers();
});

describe('KakeiboView', () => {
  it('the header leads with the verdict (plan-based), then income, goal and spent-to-date', async () => {
    await mount(<KakeiboView />);
    const head = section('Kakeibo');
    const verdict = head.querySelector('[data-goal-result]')!;
    expect(verdict.getAttribute('data-goal-result')).toBe('short');
    expect(verdict.textContent).toContain('ต่ำกว่าเป้า');
    expect(verdict.textContent).toContain('ขาดอีก');
    expect(verdict.textContent).toContain('฿2,100.00');
    expect(head.textContent).toContain('ตามแผนเหลือ ฿2,900.00 (12%) จากเป้า ฿5,000.00');
    // spent to date (14 Oct): rent 4,500 + food 1,000 + shop 1,100; the rest (2,500 + 13,000) is plan
    expect(head.textContent).toContain('ใช้ไปถึงวันนี้฿6,600.00');
    expect(head.textContent).toContain('ที่เหลือเป็นแผนล่วงหน้า ฿15,500.00');
    expect(head.querySelector('h2')).not.toBeNull();
    expect(q('[data-goal-result]')).toBe(verdict); // only one verdict on the page
  });

  it('a category row opens the ledger filtered to the rows behind its number', async () => {
    await mount(<KakeiboView />);
    act(() => section('ค่าใช้จ่ายตามใจ (WANT)').querySelector<HTMLButtonElement>('li button')!.click());
    expect(h.filters.clearFilters).toHaveBeenCalled();
    expect(h.filters.setAdvancedFilterCategory).toHaveBeenCalledWith(['c-shop']);
    expect(h.filters.setAllocationFilter).toHaveBeenCalledWith('want');
    expect(h.setActiveTab).toHaveBeenCalledWith('ledger');
    act(() => section('งบซอง').querySelector<HTMLButtonElement>('li button')!.click());
    expect(h.filters.setAdvancedFilterGroup).toHaveBeenCalledWith('g-food');
  });

  it('rows with a future-dated part say how much of the total is plan; footers carry the same note', async () => {
    await mount(<KakeiboView />);
    const need = section('ค่าใช้จ่ายจำเป็น (NEED)');
    expect(need.textContent).toContain('แผน ฿2,500.00'); // food: 1,000 done + 2,500 plan, total 3,500
    expect(need.textContent).toContain('฿3,500.00');
    expect(need.textContent).toContain('ในนี้แผน ฿2,500.00');
    const income = section('รายรับ');
    expect(income.textContent).not.toContain('แผน'); // salary already paid
  });

  it('an envelope whose plan pushes it over says so in words (colour still follows actuals only)', async () => {
    await mount(<KakeiboView />);
    const misc = [...section('งบซอง').querySelectorAll('li')].find((li) => li.textContent?.includes('ค่าใช้จ่ายจิปาถะ'))!;
    expect(misc.textContent).toContain('หลังแผน เกิน ฿13,100.00'); // budget 1,000 − 1,100 − 13,000
    const food = [...section('งบซอง').querySelectorAll('li')].find((li) => li.textContent?.includes('ค่ากิน'))!;
    expect(food.textContent).toContain('หลังแผน เกิน ฿500.00'); // budget 3,000 − 1,000 − 2,500
  });

  it('the split panel shows each loaded cycle oldest first, the current one marked, with its NEED / WANT / เงินเหลือ underneath', async () => {
    const tx = h.transactions;
    // previous cycle: income 20,000, food 15,000 NEED → 25% left (meets the goal); two cycles back has nothing → skipped
    h.transactions = [...tx, row('2026-08-25', 'c-sal', 20_000), row('2026-09-01', 'c-food', 15_000, 'need')];
    try {
      await mount(<KakeiboView />);
      const panel = section('สัดส่วนรายรับ');
      const rows = [...panel.querySelectorAll('li[data-trend]')];
      expect(rows.map((li) => li.textContent)).toEqual(['ส.ค.เหลือ 25%', 'ก.ย.เหลือ 12%']);
      expect(rows[1].getAttribute('aria-current')).toBe('true');
      expect(rows[0].querySelector('.text-income')).not.toBeNull(); // met the 20% goal
      expect(rows[1].querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('NEED ฿8,000.00 · WANT ฿14,100.00 · เงินเหลือ ฿2,900.00');
      // investing lives off-app, so the third part is เงินเหลือ, not a permanent "ลงทุน/ออม 0%"
      expect(panel.textContent).toContain('NEED฿8,000.00WANT฿14,100.00เงินเหลือ฿2,900.00');
    } finally {
      h.transactions = tx;
    }
  });

  it('a row that is all plan shows its date instead of repeating the amount; the invest box points at the leftover', async () => {
    const tx = h.transactions, cats = h.categories;
    h.categories = [...cats, { id: 'c-net', name: 'ค่าเน็ต', type: 'expense', order_index: 5, cashflow_group_id: 'g-rent' } as Category];
    GROUP_TYPE['c-net'] = 'expense';
    h.transactions = [...tx, row('2026-10-22', 'c-net', 600, 'need'), row('2026-10-23', 'c-net', 0, 'need')];
    try {
      await mount(<KakeiboView />);
      const net = [...section('ค่าใช้จ่ายคงที่ (Fix Cost)').querySelectorAll('li')].find((li) => li.textContent!.includes('c-net'))!;
      expect(net.querySelector('[data-pending]')!.textContent).toBe('รอจ่าย · 22 ต.ค.'); // the first date still ahead
      expect(net.textContent).not.toContain('แผน');
      // food: 1,000 done + 2,500 plan → a partial row keeps "แผน ฿X"
      expect(section('ค่าใช้จ่ายจำเป็น (NEED)').querySelector('[data-pending]')).toBeNull();
      expect(section('ลงทุน/ออม (ซื้อ − ขาย)').textContent).toContain('ยังไม่ได้บันทึกการลงทุน · เงินเหลือ ฿2,300.00');
    } finally {
      h.transactions = tx; h.categories = cats; delete GROUP_TYPE['c-net'];
    }
  });

  it('WANT can fold three or more rows under ฿200 into one "อื่นๆ" row (open by default)', async () => {
    const tx = h.transactions;
    for (const id of ['c-a', 'c-b', 'c-c']) GROUP_TYPE[id] = 'expense';
    h.transactions = [...tx, row('2026-10-02', 'c-a', 50, 'want'), row('2026-10-02', 'c-b', 120, 'want'), row('2026-10-02', 'c-c', 199, 'want')];
    try {
      await mount(<KakeiboView />);
      const want = () => section('ค่าใช้จ่ายตามใจ (WANT)');
      const toggle = want().querySelector<HTMLButtonElement>('button[aria-expanded]')!;
      expect(toggle.getAttribute('aria-expanded')).toBe('true');
      expect(toggle.textContent).toBe('ย่อรายการเล็ก');
      expect(want().textContent).toContain('c-a');
      act(() => toggle.click());
      expect(toggle.textContent).toBe('อื่นๆ 3 รายการ (ต่ำกว่า ฿200.00)฿369.00');
      expect(want().textContent).not.toContain('c-a');
    } finally {
      h.transactions = tx;
      for (const id of ['c-a', 'c-b', 'c-c']) delete GROUP_TYPE[id];
    }
  });

  it('income still to come is named in the header and does not raise the weekly budgets', async () => {
    const tx = h.transactions;
    await mount(<KakeiboView />);
    const budgets = () => [...document.querySelectorAll('[data-week]')].map((li) => li.textContent!.split(' / ')[1].slice(0, 9));
    const before = budgets();
    act(() => root!.unmount()); container!.remove();
    h.transactions = [...tx, row('2026-10-20', 'c-sal', 34_000)];
    try {
      await mount(<KakeiboView />);
      expect(budgets()).toEqual(before);
      expect(section('Kakeibo').textContent).toContain('รอเข้า ฿34,000.00');
    } finally {
      h.transactions = tx;
    }
  });

  it('header: a planned cycle says "ตามแผน" next to the real-to-date leftover, and under-goal-but-positive is warn, not danger', async () => {
    await mount(<KakeiboView />);
    const header = section('Kakeibo');
    expect(header.textContent).toContain('ตามแผนเหลือ ฿2,900.00 (12%)');
    expect(header.textContent).not.toContain('เหลือจริง');
    expect(hasClass(header, 'text-danger')).toBe(false);
    expect(hasClass(header, 'text-warn')).toBe(true);
  });

  it('rows carry no previous-cycle column; the reflection card still compares with the previous cycle', async () => {
    const tx = h.transactions;
    // previous cycle 25 Aug – 24 Sep: food 1,500 NEED, shop 1,100 WANT, no salary row
    h.transactions = [...tx, row('2026-09-01', 'c-food', 1_500, 'need'), row('2026-09-10', 'c-shop', 1_100, 'want')];
    try {
      await mount(<KakeiboView />);
      expect(q('[data-prev-delta]')).toBeNull();
      expect(document.body.textContent).not.toContain('เท่าเดิม');
      act(() => q<HTMLButtonElement>('[data-reflection-toggle]')!.click());
      // mid-cycle: only the over-budget envelope; comparing a half-done cycle with a whole one would read as "spent less"
      expect([...q('[data-hints]')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['ค่าใช้จ่ายจิปาถะ เกินงบ ฿100.00 (10%)']);
      act(() => root!.unmount());
      container!.remove();
      vi.setSystemTime(new Date(2026, 9, 22, 12)); // last week of the cycle (18–24 Oct): the comparison joins in, and the card opens by itself
      await mount(<KakeiboView />);
      expect([...q('[data-hints]')!.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
        'ค่าใช้จ่ายจิปาถะ เกินงบ ฿13,100.00 (1310%)',
        'ค่ากิน เกินงบ ฿500.00 (17%)',
        'WANT รวมเพิ่มขึ้น ฿13,000.00 จากรอบก่อน',
        'c-shop เพิ่มขึ้นมากที่สุด ฿13,000.00 จากรอบก่อน',
      ]);
    } finally {
      h.transactions = tx;
    }
  });

  const type = async (el: HTMLInputElement | HTMLTextAreaElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!;
    act(() => { el.focus(); setter.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); });
    act(() => el.blur());
    await flush(); await flush();
  };

  it('a goal the user sets replaces the 20% in the verdict and the weekly budgets; junk is refused and kept in the field', async () => {
    await mount(<KakeiboView />);
    const goal = () => q<HTMLInputElement>('[data-plan-strip] input')!;
    await type(goal(), 'abc');
    expect(h.save).not.toHaveBeenCalled();
    expect(goal().value).toBe('abc');
    expect(goal().getAttribute('aria-invalid')).toBe('true');
    const weekly = () => [...document.querySelectorAll('[data-week]')].map((li) => li.textContent!.split(' / ')[1].slice(0, 9));
    const before = weekly();
    await type(goal(), '2,000');
    expect(h.save).toHaveBeenLastCalledWith('kakeibo_plans', { 'cycle:2026-09': { goal: 200_000 } });
    expect(q('[data-goal-result]')!.getAttribute('data-goal-result')).toBe('met'); // leaves 2,900
    expect(weekly()).not.toEqual(before);
    await type(goal(), ''); // blank = back to 20%
    expect(q('[data-goal-result]')!.getAttribute('data-goal-result')).toBe('short');
  });

  it('a week note is saved under its week without touching the rest of the plan, and shows up in the review', async () => {
    await mount(<KakeiboView />);
    await type(q<HTMLTextAreaElement>('[data-plan-strip] textarea')!, 'ทำกับข้าวเอง');
    await type(q<HTMLTextAreaElement>('[data-week] textarea')!, 'งานเร่ง');
    const [key, value] = h.save.mock.lastCall as [string, Record<string, object>];
    expect(key).toBe('kakeibo_plans');
    expect(value['cycle:2026-09']).toMatchObject({ intent: 'ทำกับข้าวเอง', weeks: { '2026-09-25': 'งานเร่ง' } });
    act(() => q<HTMLButtonElement>('[data-reflection-toggle]')!.click());
    expect(q('[data-review]')!.textContent).toContain('ทำกับข้าวเอง');
    expect(q('[data-week-notes]')!.textContent).toContain('งานเร่ง');
  });

  it('picking a category for the 4-way split moves its money there and keeps the total', async () => {
    await mount(<KakeiboView />);
    const panel = () => section('รายจ่าย 4 หมวด');
    expect(panel().querySelector('[data-four="want"]')!.textContent).toContain('฿14,100.00');
    act(() => panel().querySelector<HTMLButtonElement>('button')!.click());
    await act(async () => { q<HTMLButtonElement>('button[aria-label="ช้อปปิ้ง: ไม่คาดคิด"]')!.click(); });
    await flush();
    expect(h.save).toHaveBeenLastCalledWith('kakeibo_four', { 'c-shop': 'unexpected' });
    expect(panel().querySelector('[data-four="unexpected"]')!.textContent).toContain('฿14,100.00');
    expect(panel().querySelector('[data-four="want"]')!.textContent).toContain('฿0.00');
    expect(panel().textContent).toContain('฿22,100.00');
  });

});

describe('KakeiboView — several months', () => {
  afterEach(() => { h.period = 'cycle:2026-09'; h.setPeriod.mockReset(); });

  it('a multi-cycle period lists each cycle newest first with a total row; a row opens that cycle', async () => {
    h.period = 'cycle:2026-08_2026-09';
    h.transactions = [...h.transactions, row('2026-08-26', 'c-sal', 20_000), row('2026-09-01', 'c-food', 2_000, 'need')];
    await mount(<KakeiboView />);
    const rows = [...document.querySelectorAll('[data-range-row]')];
    expect(rows.map((r) => r.textContent!.slice(0, 13))).toEqual(['cycle:2026-09', 'cycle:2026-08']);
    expect(rows[1].textContent).toContain('฿20,000.00');
    expect(rows[1].textContent).toContain('90%'); // 18,000 left of 20,000
    // the running cycle (Sep) stays out of the totals: its salary is in but most of its spending is not
    expect(document.querySelector('tfoot tr')!.textContent).toContain('฿20,000.00');
    expect(section('สรุปช่วงเวลา').textContent).toContain('เหลือ 90%');
    expect(section('สรุปช่วงเวลา').textContent).toContain('ไม่นับ 1 รอบที่ยังไม่จบ');
    act(() => rows[1].querySelector('button')!.click());
    expect(h.setPeriod).toHaveBeenCalledWith('cycle:2026-08');
    h.transactions = h.transactions.slice(0, -2);
  });

  it('a cycle that has not started yet is striped, badged and left out of the totals; the current one is marked', async () => {
    h.period = 'cycle:2026-09_2026-10';
    // cycle Oct starts 25 Oct (today is 14 Oct): only planned rows
    h.transactions = [...h.transactions, row('2026-10-26', 'c-sal', 25_000), row('2026-10-27', 'c-rent', 4_500, 'need')];
    try {
      await mount(<KakeiboView />);
      const rows = [...document.querySelectorAll<HTMLElement>('[data-range-row]')];
      const future = rows.find((r) => r.textContent!.startsWith('cycle:2026-10'))!;
      const now = rows.find((r) => r.textContent!.startsWith('cycle:2026-09'))!;
      expect(future.hasAttribute('data-future')).toBe(true);
      expect(future.querySelector('[data-future-badge]')!.textContent).toBe('ล่วงหน้า');
      expect(future.style.backgroundImage).toContain('repeating-linear-gradient');
      expect(now.getAttribute('aria-current')).toBe('date');
      expect(now.textContent).toContain('ตอนนี้');
      // income stays the started cycle's 25,000: the planned salary of the future cycle is not added
      expect(section('สรุปช่วงเวลา').textContent).toContain('฿25,000.00');
      expect(section('สรุปช่วงเวลา').textContent).toContain('ไม่นับ 1 รอบที่ยังไม่ถึง');
      const totalRow = document.querySelector('tfoot tr')!;
      expect(totalRow.querySelectorAll('td')[0].textContent).toBe('฿25,000.00');
    } finally {
      h.transactions = h.transactions.slice(0, -2);
    }
  });

});

describe('MonthReflection', () => {
  const setText = (el: HTMLTextAreaElement, value: string) => {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    act(() => { el.focus(); setter.call(el, value); el.dispatchEvent(new Event('input', { bubbles: true })); });
  };
  const blur = async (el: HTMLTextAreaElement) => { act(() => el.blur()); await flush(); await flush(); };
  const toggle = () => q<HTMLButtonElement>('[data-reflection-toggle]')!;
  const Card = () => {
    const [all, update] = useJsonSetting('month_reflections', parseReflections);
    return <MonthReflection all={all} update={update} />;
  };
  const mountOpen = async () => { await mount(<Card />); act(() => toggle().click()); };

  it('a failed save keeps what the user typed (the error says so)', async () => {
    await mountOpen();
    // a real request fails later: the optimistic value renders first, then the rollback does
    let fail = () => {};
    h.save.mockImplementationOnce(() => new Promise((_, reject) => { fail = () => reject(new Error('offline')); }));
    const box = q<HTMLTextAreaElement>('textarea')!;
    setText(box, 'ค่ากินใช้น้อยดี');
    await blur(box);
    await act(async () => { fail(); });
    await flush();
    expect(q('[role="alert"], #reflection-error')?.textContent).toContain('ข้อความยังอยู่ในช่อง');
    expect(q<HTMLTextAreaElement>('textarea')!.value).toBe('ค่ากินใช้น้อยดี');
    act(() => toggle().click()); // cannot fold away a failed save
    expect(q<HTMLTextAreaElement>('textarea')!.value).toBe('ค่ากินใช้น้อยดี');
  });

  it('typing the stored text back after a failed save clears the error', async () => {
    await mountOpen();
    h.save.mockRejectedValueOnce(new Error('offline'));
    const box = q<HTMLTextAreaElement>('textarea')!;
    setText(box, 'ใหม่');
    await blur(box);
    expect(q('#reflection-error')).not.toBeNull();
    setText(box, '');
    await blur(box);
    expect(q('#reflection-error')).toBeNull();
    expect(toggle().disabled).toBe(false);
  });

  it('a successful save stores the trimmed text under the period and keeps showing it', async () => {
    await mountOpen();
    const box = q<HTMLTextAreaElement>('textarea')!;
    setText(box, '  ค่ากินใช้น้อยดี  ');
    await blur(box);
    expect(h.save).toHaveBeenLastCalledWith('month_reflections', expect.objectContaining({ 'cycle:2026-09': { good: 'ค่ากินใช้น้อยดี' } }));
    expect(q<HTMLTextAreaElement>('textarea')!.value).toBe('ค่ากินใช้น้อยดี');
  });
});
