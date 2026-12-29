// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import ExpenseProportion from '../ExpenseProportion';
import { click, q, byText } from '@/test-utils/dom';
import type { TransactionDisplay } from '@/types';

// Real panel, rows and maths. Replaced: the dashboard context, "today", and the list of biggest rows (its own test file).
const h = vi.hoisted(() => ({ ctx: {} as Record<string, unknown>, picked: undefined as { id: string } | undefined, cut: undefined as string[] | undefined }));
vi.mock('@/views/Dashboard/context/DashboardContext', () => ({ useDashboardContext: () => h.ctx }));
vi.mock('@/hooks/useToday', () => ({ default: () => '2026-10-15' }));
vi.mock('@/views/Dashboard/components/TopTransactions', () => ({ default: (p: { category?: { id: string }; excludedIds?: string[] }) => { h.picked = p.category; h.cut = p.excludedIds; return null; } }));

const cats = [
  { id: 'c-food', name: 'ค่ากิน', color: '#F97316', amount: 30_000, percentage: '37.5' },
  { id: 'c-rent', name: 'ที่พัก', color: '#38BDF8', amount: 40_000, percentage: '50.0' },
  { id: 'c-fun', name: 'บันเทิง', color: '#A855F7', amount: 10_000, percentage: '12.5' },
];
const tx = (date: string, category_id: string, amount: number): TransactionDisplay =>
  ({ id: `${date}${category_id}`, date, category: category_id, category_id, description: '', amount, group_type: 'expense' });

const set = (analytics: Record<string, unknown> = {}, over: Record<string, unknown> = {}) => {
  h.ctx = {
    filterPeriod: '2026-10', showSkeleton: false, transactions: [], dashboardCategory: ['ALL'],
    analytics: { sortedCats: cats, categoryTotal: 80_000, totalIncome: 100_000, netCashflow: 20_000, ...analytics },
    ...over,
  };
};

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<ExpenseProportion />));
};
const text = () => container!.textContent ?? '';
const rows = () => [...container!.querySelectorAll<HTMLElement>('li:not([aria-hidden])')];
const row = (name: string) => rows().find(r => r.textContent!.includes(name))!;
const tip = (name: string) => row(name).querySelector('button')!.title;
const cut = (name: string) => click(q(`[aria-label="ลองตัดออก: ${name}"]`));

beforeEach(() => { set(); h.picked = undefined; });
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
});

describe('ExpenseProportion', () => {
  it('lists every category biggest first with its amount and share, and the total', () => {
    mount();
    expect(rows().map(r => r.querySelector('button')!.getAttribute('aria-label'))).toEqual([
      'ที่พัก: ฿40,000.00 (50.0%)', 'ค่ากิน: ฿30,000.00 (37.5%)', 'บันเทิง: ฿10,000.00 (12.5%)',
    ]);
    expect(text()).toContain('รวม ฿80,000.00');
  });

  it('no expenses: says so', () => {
    set({ sortedCats: [], categoryTotal: 0 });
    mount();
    expect(text()).toContain('ไม่มีข้อมูลรายจ่าย');
    expect(rows()).toHaveLength(0);
  });

  it('compares with the average of the 3 months before, and says how far above it a category is', () => {
    set({}, { transactions: [tx('2026-09-05', 'c-food', 30_000), tx('2026-08-05', 'c-food', 30_000), tx('2026-09-01', 'c-rent', 120_000), tx('2026-10-05', 'c-food', 30_000)] });
    mount();
    expect(tip('ค่ากิน')).toContain('ปกติ ฿20,000'); // 60,000 / 3; October itself is not in it
    expect(tip('ค่ากิน')).toContain('มากกว่าปกติ ฿10,000');
    expect(tip('ที่พัก')).toContain('ปกติ ฿40,000');
    expect(tip('ที่พัก')).not.toContain('มากกว่าปกติ');
    expect(tip('บันเทิง')).not.toContain('ปกติ');
  });

  it('several months have no fair average to compare with', () => {
    const transactions = [tx('2026-09-05', 'c-food', 30_000)];
    set({}, { filterPeriod: '2026', transactions });
    mount();
    expect(tip('ค่ากิน')).not.toContain('ปกติ ฿');
  });

  it('what-if: cutting categories adds exactly their amounts to what is left, and can be undone', () => {
    mount();
    cut('บันเทิง');
    expect(text()).toContain('ถ้าตัด 1 หมวด ประหยัด ฿10,000.00 · เงินเหลือเป็น ฿30,000.00 (30.0%)');
    cut('ค่ากิน');
    expect(text()).toContain('ถ้าตัด 2 หมวด ประหยัด ฿40,000.00 · เงินเหลือเป็น ฿60,000.00 (60.0%)');
    expect(h.cut).toEqual(['c-fun', 'c-food']); // the list of biggest rows leaves them out too
    click(byText('button', 'คืนค่า'));
    expect(text()).not.toContain('ถ้าตัด');
    expect(h.cut).toEqual([]);
  });

  it('what-if without income gives no percentage', () => {
    set({ totalIncome: 0, netCashflow: -80_000 });
    mount();
    cut('บันเทิง');
    expect(text()).toContain('เงินเหลือเป็น −฿70,000.00');
    expect(text()).not.toMatch(/NaN|Infinity/);
  });

  it('picking a category narrows the list beside it; picking it again goes back to all', () => {
    mount();
    click(row('ค่ากิน').querySelector('button'));
    expect(h.picked?.id).toBe('c-food');
    click(row('ค่ากิน').querySelector('button'));
    expect(h.picked).toBeUndefined();
  });
});
