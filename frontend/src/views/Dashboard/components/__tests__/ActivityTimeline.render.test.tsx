// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import ActivityTimeline, { getHeatmapColor } from '../ActivityTimeline';
import { click } from '@/test-utils/dom';

const h = vi.hoisted(() => ({ ctx: {} as Record<string, any>, yearRows: null as null | Promise<unknown[]> }));
vi.mock('@/views/Dashboard/context/DashboardContext', () => ({ useDashboardContext: () => h.ctx }));
// the spending mode fetches the strip's year itself; by default it never answers (period-only colours)
vi.mock('@/services/api', () => ({ transactionService: { getAll: () => h.yearRows ?? new Promise(() => {}) } }));

const WORK = { id: 'dt-work', name: 'workday', label: 'วันทำงาน', color: '#3B82F6' };
const HOL = { id: 'dt-hol', name: 'holiday', label: 'วันหยุด', color: '#F59E0B' };
const OT = { id: 'dt-ot', name: 'ot', label: 'โอที', color: '#10B981' };

const range = (from: string, to: string) => {
  const out: string[] = [];
  const d = new Date(`${from}T00:00:00Z`);
  for (const end = new Date(`${to}T00:00:00Z`); d <= end; d.setUTCDate(d.getUTCDate() + 1)) out.push(d.toISOString().slice(0, 10));
  return out;
};
// 2026-01-01 is a Thursday: week 1 = Thu–Sat, week 2 = Sun 4 – Sat 10.
const JAN = range('2026-01-01', '2026-01-10');

const set = (analytics: Record<string, unknown> = {}, ctx: Record<string, unknown> = {}) => {
  h.ctx = {
    analytics: { dayTypeCounts: { 'dt-work': 7, 'dt-hol': 3 }, datesInPeriod: JAN, dailyAllMap: {}, globalMaxThreshold: 600, ...analytics },
    dayTypeConfig: [WORK, HOL, OT], dayTypes: {}, showSkeleton: false, filterPeriod: '2026-01', ...ctx,
  };
};

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<ActivityTimeline />));
};

/** Reads a colour back the way the DOM stores it, so '#3B82F6' and 'rgb(59, 130, 246)' compare equal. */
const norm = (prop: 'backgroundColor' | 'borderColor', v: string) => {
  const d = document.createElement('div');
  d.style[prop] = v;
  return d.style[prop];
};
/** Day cells of the selected period (the strip also draws the rest of the year, faint). */
const cells = () => [...document.querySelectorAll<HTMLButtonElement>('button[aria-label][data-in-period]')];
const allCells = () => [...document.querySelectorAll<HTMLButtonElement>('button[aria-label]')];
const labels = () => cells().map(c => c.getAttribute('aria-label'));
const toggle = (text: string) => [...document.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')].find(b => b.textContent?.trim() === text)!;

beforeEach(() => {
  // "Today" must not depend on the day the suite runs.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 5, 12));
  set();
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('ActivityTimeline — spending level mode', () => {
  const spend = { '2026-01-01': 100, '2026-01-02': 300, '2026-01-03': 900 }; // threshold 600 → levels 1, 3, 6
  const openHeatmap = () => click(toggle('ระดับการจ่าย'));

  it('colours a day by how big it is against the highest day, and spells the amount out', () => {
    set({ dailyAllMap: spend });
    mount();
    openHeatmap();
    expect(labels()[0]).toBe('พฤ. 1 ม.ค. 26, ยอดรายจ่าย: 100.00 บาท');
    expect(cells()[0].style.backgroundColor).toBe(norm('backgroundColor', getHeatmapColor(1)));
    expect(cells()[1].style.backgroundColor).toBe(norm('backgroundColor', getHeatmapColor(3)));
    expect(cells()[2].style.backgroundColor).toBe(norm('backgroundColor', getHeatmapColor(6)));
    expect(labels()[2]).toContain('900.00 บาท');
    expect(new Set([0, 1, 2].map(i => cells()[i].style.backgroundColor)).size).toBe(3);
  });

  it('without a global maximum the scale is 100 ฿', () => {
    set({ dailyAllMap: { '2026-01-01': 50 }, globalMaxThreshold: undefined });
    mount();
    openHeatmap();
    expect(cells()[0].style.backgroundColor).toBe(norm('backgroundColor', getHeatmapColor(3))); // 50 / 100 = level 3
  });

});

describe('ActivityTimeline — year strip', () => {

  it('spending mode: until the year has loaded only the period is coloured, then the whole year on one scale', async () => {
    let answer!: (rows: unknown[]) => void;
    h.yearRows = new Promise(r => { answer = r; });
    set({ datesInPeriod: range('2026-01-05', '2026-01-10'), dailyAllMap: { '2026-01-05': 100 } });
    mount();
    click(toggle('ระดับการจ่าย'));
    const jan1 = () => allCells().find(c => c.getAttribute('aria-label')!.startsWith('พฤ. 1 ม.ค. 26'))!;
    expect(jan1().getAttribute('aria-label')).toContain('ยังไม่มีข้อมูลยอด');
    await act(async () => answer([
      { date: '2026-01-01', amount: 900, group_type: 'expense' },
      { date: '2026-01-01', amount: 5000, group_type: 'income' },   // not spend
      { date: '2026-01-05', amount: 100, group_type: 'expense' },
    ]));
    expect(jan1().getAttribute('aria-label')).toContain('900.00 บาท');
    expect(jan1().style.backgroundColor).toBe(norm('backgroundColor', getHeatmapColor(6)));
    expect(jan1().className).toContain('opacity-30'); // still outside the period: faint
    h.yearRows = null;
  });
});
