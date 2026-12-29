import { describe, it, expect } from 'vitest';
import { getAxisChartOptions } from '../chartOptions';

const tick = (opts: any) => (v: unknown) => opts.scales.y.ticks.callback(v);

describe('axis tick labels', () => {
  const f = tick(getAxisChartOptions());

  it('shortens thousands and millions, and leaves small numbers alone', () => {
    expect(f(0)).toBe('0');
    expect(f(250)).toBe('250');
    expect(f(1000)).toBe('1.0k');
    expect(f(12_500)).toBe('12.5k');
    expect(f(1_000_000)).toBe('1.0M');
    expect(f(2_500_000)).toBe('2.5M');
  });

  it('shortens negative values the same way (a deficit month sits on the same axis)', () => {
    expect(f(-250)).toBe('−250');
    expect(f(-1000)).toBe('−1.0k');
    expect(f(-12_500)).toBe('−12.5k');
    expect(f(-2_500_000)).toBe('−2.5M');
  });

  it('passes a category label through untouched', () => {
    expect(f('ม.ค.')).toBe('ม.ค.');
  });
});

describe('scales', () => {
  it('x ticks follow the autoSkip flag (a single month shows every day)', () => {
    expect((getAxisChartOptions(true) as any).scales.x.ticks.autoSkip).toBe(true);
    expect((getAxisChartOptions(false) as any).scales.x.ticks.autoSkip).toBe(false);
  });

  it('y gets headroom above the tallest bar', () => {
    expect((getAxisChartOptions() as any).scales.y).toMatchObject({ type: 'linear', grace: '15%' });
  });
});

describe('tooltips', () => {
  const ctx = { dataset: { label: 'ค่ากิน' }, parsed: { y: 1234.5 }, label: 'อาหาร', raw: 1234.5 };

  it('writes "name: ฿amount"', () => {
    expect((getAxisChartOptions() as any).plugins.tooltip.callbacks.label(ctx)).toBe(' ค่ากิน: ฿1,234.50');
  });

});
