// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import TopTransactions from '../TopTransactions';
import { q } from '@/test-utils/dom';
import type { Category, TransactionDisplay } from '@/types';

const h = vi.hoisted(() => ({ ctx: {} as Record<string, unknown> }));
vi.mock('@/views/Dashboard/context/DashboardContext', () => ({ useDashboardContext: () => h.ctx }));

const categories: Category[] = [
  { id: 'c-food', name: 'ค่ากิน', type: 'expense', allocation_type: 'need' },
  { id: 'c-fun', name: 'บันเทิง', type: 'expense', allocation_type: 'want' },
  { id: 'c-trip', name: 'เที่ยว', type: 'expense' }, // no allocation: counts as WANT
  { id: 'c-salary', name: 'เงินเดือน', type: 'income' },
  { id: 'c-gold', name: 'ออมทอง', type: 'savings' },
];
const tx = (id: string, amount: number, category_id: string, extra: Partial<TransactionDisplay> = {}): TransactionDisplay => {
  const cat = categories.find(c => c.id === category_id)!;
  return { id, date: '2026-01-05', category: cat.name, category_id, description: id, amount, group_type: cat.type, ...extra };
};

const set = (over: Record<string, unknown> = {}) => {
  h.ctx = {
    transactions: [], categories, filterPeriod: 'ALL',
    showSkeleton: false, ...over,
  };
};

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = (props: React.ComponentProps<typeof TopTransactions> = {}) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<TopTransactions {...props} />));
};
/** Row descriptions in display order. */
const titles = () => [...document.querySelectorAll('p[title]')].map(p => p.textContent);
const chip = () => q('[data-sum]');

/** jsdom has no layout: give the list a height (without one it keeps its first guess, 7 rows). */
const listHeight = (px: number) => vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(px);

beforeEach(() => set());
afterEach(() => {
  vi.restoreAllMocks();
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
});

describe('TopTransactions — which rows', () => {
  it('lists expenses only, biggest first, and ranks them', () => {
    set({ transactions: [
      tx('small', 100, 'c-food'), tx('big', 900, 'c-fun'), tx('mid', 450, 'c-trip'),
      tx('pay', 30_000, 'c-salary'), tx('invest', 5_000, 'c-gold'),
    ] });
    mount();
    expect(titles()).toEqual(['big', 'mid', 'small']);
    expect([...document.querySelectorAll('[data-rank]')].map(d => d.textContent)).toEqual(['1', '2', '3']);
  });

  it('a row with no group_type falls back to its category type, or a negative amount', () => {
    set({ transactions: [
      { ...tx('legacy-exp', 100, 'c-food'), group_type: undefined },
      { ...tx('legacy-inc', 900, 'c-salary'), group_type: undefined },
    ] });
    mount();
    expect(titles()).toEqual(['legacy-exp']);
  });
});

describe('TopTransactions — monthly bills over several months', () => {
  it('are left out at first, then shown as one row per bill with the payments added up', () => {
    set({ transactions: [
      tx('r1', 4500, 'c-food', { description: 'Rent', date: '2025-11-30' }),
      tx('r2', 4500, 'c-food', { description: 'rent ', date: '2025-12-31' }),
      tx('r3', 4600, 'c-food', { description: 'Rent', date: '2099-01-31' }), // entered ahead
      tx('gpu', 9000, 'c-fun'),
    ] });
    mount();
    expect(titles()).toEqual(['gpu']);

    act(() => q<HTMLButtonElement>('button[aria-pressed]')!.click());
    expect(titles()).toEqual(['Rent', 'gpu']);
    const rent = q('li')!.textContent;
    expect(rent).toContain('13,600.00');
    expect(rent).toContain('×3 · แผน 1');
    expect(chip()!.textContent).toContain('22,600.00');
    expect(chip()!.textContent).toContain('100%');
  });
});

describe('TopTransactions — a picked category', () => {
  it('lists only its rows, and the share is of that category', () => {
    listHeight(40); // one row
    set({ transactions: [tx('rice', 300, 'c-food'), tx('snack', 100, 'c-food'), tx('film', 900, 'c-fun')] });
    mount({ category: { id: 'c-food', name: 'ค่ากิน' } });
    expect(titles()).toEqual(['rice']);
    expect(chip()!.textContent).toContain('75%'); // 300 of the 400 spent on food
  });

  it('cut categories leave the ranking and the share, unless one is picked', () => {
    listHeight(40);
    set({ transactions: [tx('rice', 300, 'c-food'), tx('snack', 100, 'c-food'), tx('film', 900, 'c-fun')] });
    mount({ excludedIds: ['c-fun'] });
    expect(titles()).toEqual(['rice']);
    expect(chip()!.textContent).toContain('75%');
    act(() => root!.render(<TopTransactions excludedIds={['c-fun']} category={{ id: 'c-fun', name: 'บันเทิง' }} />));
    expect(titles()).toEqual(['film']);
  });
});

describe('TopTransactions — the total chip', () => {
  it('sums the shown rows and says what share of all matching expenses they are', () => {
    const rows = Array.from({ length: 8 }, (_, i) => tx(`t${i}`, 100, 'c-food')); // 800 in total, 7 shown
    set({ transactions: rows });
    mount();
    expect(chip()!.textContent).toContain('700.00');
    expect(chip()!.textContent).toContain('88%'); // 700 / 800
    expect(chip()!.title).toBe('คิดเป็น 88% ของรายจ่ายทั้งหมดตามเงื่อนไข (฿800.00)');
  });

  it('a taller panel shows more rows, and the sum follows', () => {
    listHeight(470);
    set({ transactions: Array.from({ length: 12 }, (_, i) => tx(`t${i}`, 100, 'c-food')) });
    mount();
    expect(titles()).toHaveLength(10);
    expect(chip()!.textContent).toContain('1,000.00');
  });

  it('everything fits: 100%', () => {
    set({ transactions: [tx('a', 250, 'c-food'), tx('b', 250, 'c-fun')] });
    mount();
    expect(chip()!.textContent).toContain('500.00');
    expect(chip()!.textContent).toContain('100%');
  });
});

describe('TopTransactions — row details', () => {

  it('shows the amount without a sign and the category name from the category list', () => {
    set({ transactions: [tx('a', -1234.5, 'c-food')] });
    mount();
    expect(document.body.textContent).toContain('1,234.50');
    expect(document.body.textContent).not.toContain('-1,234.50');
    expect(q('li p')!.title).toContain('ค่ากิน');
  });

});
