// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { Chart, defaults, type Plugin } from 'chart.js';
import { tc } from '@/constants/theme';
import '../chartSetup';

describe('chartSetup', () => {
  it('registers every chart type the Dashboard and Portfolio draw, and sets the chart defaults', () => {
    for (const id of ['bar', 'line', 'doughnut', 'sankey']) expect(Chart.registry.getController(id)).toBeTruthy();
    for (const id of ['arc', 'flow']) expect(Chart.registry.getElement(id)).toBeTruthy();
    expect(defaults.font.family).toBe("'Inter', 'Bai Jamjuree', sans-serif");
    expect(defaults.color).toBe(tc('ink-body'));
    expect(defaults.borderColor).toBe(tc('line'));
  });

  it('applies a resize Chart.js was still holding when the animation ended', () => {
    const { afterRender } = Chart.registry.getPlugin('applyHeldResize') as Plugin;
    const run = (held: object | null) => {
      const chart = { _resizeBeforeDraw: held, draw: vi.fn() };
      afterRender!.call({} as never, chart as unknown as Chart, {}, {});
      return chart.draw;
    };
    expect(run({ width: 870, height: 520 })).toHaveBeenCalledOnce();
    expect(run(null)).not.toHaveBeenCalled();
  });
});
