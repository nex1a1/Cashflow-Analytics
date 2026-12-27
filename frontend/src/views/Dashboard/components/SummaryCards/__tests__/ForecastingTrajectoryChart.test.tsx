// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { ForecastingTrajectoryChart } from '../Forecasting/ForecastingTrajectoryChart';
import { tc } from '@/constants/theme';
import '@/test-utils/dom';

const ro = vi.hoisted(() => ({ cb: null as null | ((e: unknown[]) => void), disconnect: vi.fn() }));
globalThis.ResizeObserver = class {
  constructor(cb: (e: unknown[]) => void) { ro.cb = cb; }
  observe() {}
  disconnect() { ro.disconnect(); }
} as unknown as typeof ResizeObserver;

// Geometry of the chart at its default 800-unit width: plot runs x 54 → 664, y 20 → 210.
const PAD_L = 54, PLOT_W = 610, BASE = 210;
const dayX = (d: number, days = 30) => PAD_L + (d / days) * PLOT_W;

const SERIES = [1000, 1000, 2500, 3000, 3000, 4000, 5000, 5200, 6000, 7000];
const base = {
  currentDay: 10, lastDayOfMonth: 30, maxAllowedExpense: 30000,
  fixedTotal: 0, variableUpToToday: 0,
  projectedExpense: 21000, projectedSurplus: 9000, actualDailySeries: SERIES,
};
type Props = typeof base;

let root: Root | null = null;
let container: HTMLElement;
const mount = (p: Partial<Props> = {}) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<ForecastingTrajectoryChart {...base} {...p} />));
};
const svg = () => container.querySelector('svg')!;
const hover = (x: number, width = 800) => {
  const s = svg();
  s.getBoundingClientRect = () => ({ left: 0, top: 0, width, height: 202, right: width, bottom: 202, x: 0, y: 0, toJSON() {} }) as DOMRect;
  act(() => { s.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x })); });
};
const tip = () => container.querySelector('g.pointer-events-none');
const texts = () => [...container.querySelectorAll('text')].map(t => t.textContent ?? '');
const pathBy = (width: string) => [...container.querySelectorAll('path')].find(p => p.getAttribute('stroke-width') === width)!;

beforeEach(() => { ro.cb = null; ro.disconnect.mockClear(); });
afterEach(() => {
  if (root) act(() => root!.unmount());
  root = null;
  document.body.innerHTML = '';
});

describe('ForecastingTrajectoryChart: 20% target line', () => {
  it('draws the target with its amount and explains it in the legend', () => {
    mount({ targetExpense: 24000 } as Partial<Props>);
    expect(texts()).toContain('เป้าเหลือ 20% ฿24,000.00');
    expect(container.textContent).toContain('เส้นเป้าเหลือ 20%');
    const line = container.querySelector('line[data-target]')!;
    // maxY = 30000 * 1.12 = 33600, plot height 190 → 24000 sits at 210 - (24000 / 33600) * 190
    expect(Number(line.getAttribute('y1'))).toBeCloseTo(BASE - (24000 / 33600) * 190);
  });

  it('no income, no target: nothing to draw', () => {
    mount({ targetExpense: 0 } as Partial<Props>);
    expect(container.querySelector('line[data-target]')).toBeNull();
    expect(container.textContent).not.toContain('เส้นเป้าเหลือ');
  });
});

describe('ForecastingTrajectoryChart', () => {
  it('draws the tried-out daily amount to its own month end, and nothing when none is tried', () => {
    mount();
    expect(container.querySelector('[data-trial]')).toBeNull();
    act(() => root!.unmount());
    mount({ trialExpense: 24000 } as Partial<Props>);
    expect(Number(container.querySelector('[data-trial] circle')!.getAttribute('cy'))).toBeCloseTo(BASE - (24000 / 33600) * 190);
  });

  it('labels spend to date, the month-end projection and the ceiling, with quarter marks of the ceiling on the axis', () => {
    mount();
    const all = texts();
    expect(all).toContain('วันนี้: ฿7,000.00');
    expect(all).toContain('จบเดือน ฿21,000.00');
    expect(all).toContain('เพดาน ฿30,000.00');
    for (const v of ['฿30,000', '฿22,500', '฿15,000', '฿7,500', '฿0']) expect(all).toContain(v);
    // one point per recorded day after the ฿0 start of the month, starting at the baseline
    const d = pathBy('2.5').getAttribute('d')!;
    expect(d.startsWith(`M ${PAD_L} ${BASE}`)).toBe(true);
    expect(d.split(' L ')).toHaveLength(SERIES.length + 1);
  });

  it('falls back to fixed + day-to-day spend when there is no daily series yet', () => {
    mount({ actualDailySeries: [], fixedTotal: 4000, variableUpToToday: 1500 });
    expect(texts()).toContain('วันนี้: ฿5,500.00');
    hover(dayX(10)); // the tooltip agrees with the pill
    expect(tip()!.textContent).toContain('สะสม: ฿5,500.00');
  });

  it('hovering a past day shows what was spent that day, the running total and its share of the ceiling', () => {
    mount();
    expect(tip()).toBeNull();
    hover(dayX(1));
    expect(tip()!.textContent).toContain('วัน 1');
    expect(tip()!.textContent).toContain('+฿1,000');
    hover(dayX(2)); // nothing new that day
    expect(tip()!.textContent).toContain('฿0');
    expect(tip()!.textContent).not.toContain('+฿');
    expect(tip()!.textContent).toContain('สะสม: ฿1,000.00');
    expect(tip()!.textContent).toContain('3% เพดาน');
    hover(dayX(3));
    expect(tip()!.textContent).toContain('+฿1,500');
    expect(tip()!.textContent).toContain('สะสม: ฿2,500.00');
    expect(tip()!.textContent).toContain('8% เพดาน');
  });

  it('marks today, and projects future days along the straight line to the month-end estimate', () => {
    mount();
    hover(dayX(10));
    expect(tip()!.textContent).toContain('(วันนี้)');
    expect(tip()!.textContent).toContain('+฿1,000');
    hover(dayX(20));
    const t = tip()!.textContent!;
    expect(t).toContain('(คาดการณ์)');
    expect(t).toContain('วันละ ฿700'); // (21,000 − 7,000) / 20 days left
    expect(t).toContain('สะสม: ฿14,000.00'); // halfway from 7,000 to 21,000
    expect(t).toContain('47% เพดาน');
    expect(tip()!.querySelector('line')!.getAttribute('stroke')).toBe(tc('income'));
  });

});
