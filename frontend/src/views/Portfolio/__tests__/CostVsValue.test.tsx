// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import CostVsValue from '../CostVsValue';
import { click } from '@/test-utils/dom';
import { tc } from '@/constants/theme';
import { formatThaiDateShort } from '@/utils/formatters';
import { mkAsset, mkPortfolio, trade } from './fixtures';
import type { Portfolio } from '@/types';

type ChartProps = { data: any; options: any };
const h = vi.hoisted(() => ({ lines: [] as ChartProps[] }));
vi.mock('react-chartjs-2', async () => {
  const React = await import('react');
  return {
    Line: (p: ChartProps) => { h.lines.push(p); return React.createElement('div', { 'data-testid': 'line-chart' }); },
  };
});

const lastLine = () => h.lines[h.lines.length - 1];

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = (p: Portfolio) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<CostVsValue portfolio={p} />));
};
const rerender = (p: Portfolio) => act(() => root!.render(<CostVsValue portfolio={p} />));
const text = () => container!.textContent ?? '';
const tab = (label: string) => [...container!.querySelectorAll<HTMLElement>('[role="tab"]')].find(t => t.textContent === label)!;
const goto = (label: string) => click(tab(label));

// Bravo 180 > Alpha 150 > Charlie (unpriced, cost 50); Delta is sold out
const alpha = () => mkAsset('a', { name: 'Alpha', units: 1, cost: 100, marketValue: 150, trades: [trade('t1', '2026-03-10', 'buy', 1, 100)] });
const bravo = () => mkAsset('b', { name: 'Bravo', units: 1, cost: 200, marketValue: 180, trades: [trade('t2', '2026-03-10', 'buy', 1, 200), trade('t3', '2026-04-01', 'sell', 1, 30)] });
const charlie = () => mkAsset('c', { name: 'Charlie', units: 1, cost: 50, marketValue: null });
const delta = () => mkAsset('d', { name: 'Delta', units: 0, cost: 0, marketValue: null, trades: [trade('t4', '2026-02-01', 'buy', 1, 999)] });
const base = () => mkPortfolio([alpha(), bravo(), charlie(), delta()], { marketValue: 330, cost: 300 });

beforeEach(() => {
  h.lines.length = 0;
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 8, 12, 0, 0));
});
afterEach(() => {
  vi.useRealTimers();
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
});

describe('CostVsValue per-asset tab', () => {
  const rowOf = (name: string) => [...container!.querySelectorAll('.gap-4 > div')].find(d => d.querySelector('span.truncate')?.textContent === name) as HTMLElement;
  const widths = (name: string) => [...rowOf(name).querySelectorAll<HTMLElement>('.h-3')].map(b => b.firstElementChild ? (b.firstElementChild as HTMLElement).style.width : null);
  const values = (name: string) => [...rowOf(name).querySelectorAll('.h-3 + span')].map(s => s.textContent);

  it('gain and its percentage of cost, in the income colour', () => {
    mount(base());
    goto('รายสินทรัพย์');
    const g = rowOf('Alpha').querySelector('.items-baseline span.font-mono')!;
    expect(g.textContent).toBe('+฿50.00 (+50.0%)');
    expect(g.classList.contains('text-income')).toBe(true);
  });

  it('loss: real minus, soft grey not red, negative percentage', () => {
    mount(base());
    goto('รายสินทรัพย์');
    const g = rowOf('Bravo').querySelector('.items-baseline span.font-mono')!;
    expect(g.textContent).toBe('−฿20.00 (−10.0%)');
    expect(g.classList.contains('text-ink-soft')).toBe(true);
  });

  it('unpriced: no gain line, "no price" in place of the value bar', () => {
    mount(base());
    goto('รายสินทรัพย์');
    expect(rowOf('Charlie').querySelector('.items-baseline span.font-mono')).toBeNull();
    expect(values('Charlie')).toEqual(['฿50.00', 'ยังไม่มีราคา']);
    expect(widths('Charlie')[1]).toBeNull();
  });

  it('a value of exactly the cost is neutral, not a gain', () => {
    mount(mkPortfolio([mkAsset('e', { name: 'Even', units: 1, cost: 100, marketValue: 100 })]));
    goto('รายสินทรัพย์');
    const g = rowOf('Even').querySelector('.items-baseline span.font-mono')!;
    expect(g.textContent).toBe('฿0.00 (0.0%)');
    expect(g.classList.contains('text-ink-display')).toBe(true);
    expect(rowOf('Even').querySelectorAll('.h-3 > div')[1].className).toContain('bg-ink-soft');
  });

  it('zero cost: the gain without a percentage (no division by zero)', () => {
    mount(mkPortfolio([mkAsset('f', { name: 'Free', units: 1, cost: 0, marketValue: 10 })]));
    goto('รายสินทรัพย์');
    expect(rowOf('Free').querySelector('.items-baseline span.font-mono')!.textContent).toBe('+฿10.00');
  });

  it('an unpriced asset is ranked by its cost, wherever it sits in the list', () => {
    const priced = (id: string, value: number) => mkAsset(id, { name: id, units: 1, cost: 10, marketValue: value });
    const unpriced = mkAsset('Big', { name: 'Big', units: 1, cost: 500, marketValue: null });
    const a = priced('A', 180); const b = priced('B', 150);
    for (const order of [[a, unpriced, b], [unpriced, a, b], [a, b, unpriced], [b, unpriced, a], [b, a, unpriced], [unpriced, b, a]]) {
      mount(mkPortfolio(order));
      goto('รายสินทรัพย์');
      expect([...container!.querySelectorAll('.gap-4 > div span.truncate')].map(s => s.textContent)).toEqual(['Big', 'A', 'B']);
      act(() => root!.unmount()); container!.remove(); root = null; container = null;
    }
  });

  it('recomputes when the assets change', () => {
    mount(base());
    goto('รายสินทรัพย์');
    rerender(mkPortfolio([mkAsset('z', { name: 'Zulu', units: 1, cost: 10, marketValue: 20 })]));
    expect([...container!.querySelectorAll('.gap-4 > div span.truncate')].map(s => s.textContent)).toEqual(['Zulu']);
  });
});

describe('CostVsValue history tab', () => {
  const dayNum = (iso: string) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86_400_000;
  const withHistory = (history: Portfolio['history'], totals: Partial<Portfolio['totals']> = { marketValue: 330, cost: 300 }) =>
    mkPortfolio([alpha()], totals, { history });

  it('is the default tab; draws value and net invested lines on a real-day x axis, ending with today from live totals', () => {
    mount(withHistory([{ date: '2026-10-01', marketValue: 300, cost: 280 }, { date: '2026-10-05', marketValue: 320, cost: 290 }]));
    const [value, invested] = lastLine().data.datasets;
    expect(value.label).toBe('มูลค่า');
    expect(invested.label).toBe('เงินลงทุน');
    expect(value.data).toEqual([
      { x: dayNum('2026-10-01'), y: 300 }, { x: dayNum('2026-10-05'), y: 320 }, { x: dayNum('2026-10-08'), y: 330 },
    ]);
    expect(invested.data.map((p: { y: number }) => p.y)).toEqual([100, 100, 100]);
    expect(invested.stepped).toBe(true);
    expect(invested.borderDash).toEqual([4, 4]);
  });

  it('tooltip title is the day, its lines carry the series name and baht; x axis ticks are dates', () => {
    mount(withHistory([{ date: '2026-10-01', marketValue: 300, cost: 280 }]));
    const o = lastLine().options;
    expect(o.scales.x.type).toBe('linear');
    expect(o.plugins.tooltip.callbacks.title([{ parsed: { x: dayNum('2026-10-01') } }])).toBe(formatThaiDateShort('2026-10-01'));
    expect(o.plugins.tooltip.callbacks.label({ dataset: { label: 'มูลค่า' }, parsed: { y: 1234.5 } })).toBe(' มูลค่า: ฿1,234.50');
    expect(o.scales.x.ticks.callback(dayNum('2026-10-05'))).toBe(formatThaiDateShort('2026-10-05'));
    expect(o.scales.x.ticks.callback(String(dayNum('2026-10-05')))).toBe(formatThaiDateShort('2026-10-05'));
    expect(o.scales.x.ticks.callback(dayNum('2026-10-05') + 0.6)).toBe(formatThaiDateShort('2026-10-06')); // a half-way tick lands on the nearest day
    expect(o.scales.x.ticks.maxTicksLimit).toBe(8);
    expect(o.scales.x.ticks.precision).toBe(0);
    expect(o.scales.y.ticks.callback(10)).toBe('฿10');
    expect(o.interaction).toEqual({ mode: 'index', intersect: false });
    expect(o.plugins.legend.display).toBe(false);
  });

  it('picking a range cuts the chart and the profit change; a range longer than the history is disabled', () => {
    mount(withHistory([{ date: '2026-08-01', marketValue: 90, cost: 100 }, { date: '2026-09-05', marketValue: 350, cost: 100 }]));
    const btn = (label: string) => [...container!.querySelectorAll<HTMLButtonElement>('[role="group"] button')].find(b => b.textContent === label)!;
    expect(text()).toContain('กำไร/ขาดทุนเปลี่ยนไป +฿240.00');
    expect(btn('3 เดือน').disabled).toBe(true);
    click(btn('1 เดือน'));
    expect(btn('1 เดือน').getAttribute('aria-pressed')).toBe('true');
    expect(lastLine().options.scales.x.min).toBe(dayNum('2026-09-05'));
    expect(text()).toContain('กำไร/ขาดทุนเปลี่ยนไป −฿20.00');
  });

  it('fewer than two recorded days: a message with the count instead of a chart', () => {
    mount(withHistory([]));
    expect(text()).toContain('ตอนนี้มี 1 วัน');
    expect(h.lines.length).toBe(0);
  });

  it('follows new totals even when the history array is the same object', () => {
    const history = [{ date: '2026-10-01', marketValue: 300, cost: 280 }];
    mount(withHistory(history, { marketValue: 330, cost: 300 }));
    rerender(withHistory(history, { marketValue: 400, cost: 310 }));
    expect(lastLine().data.datasets[0].data.at(-1).y).toBe(400);
  });

  it('follows new history even when the totals object is the same', () => {
    const totals = { marketValue: 330, cost: 300 };
    const p1 = withHistory([{ date: '2026-10-01', marketValue: 300, cost: 280 }], totals);
    mount(p1);
    const p2 = { ...p1, history: [{ date: '2026-09-01', marketValue: 100, cost: 90 }, { date: '2026-10-01', marketValue: 300, cost: 280 }] };
    rerender(p2);
    expect(lastLine().data.datasets[0].data).toHaveLength(3);
  });
});
