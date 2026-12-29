import { describe, it, expect } from 'vitest';
import { periodUnitDates } from '@/utils/dateHelpers';
import { stripBlocks, stripWeeks } from '../yearStrip';

const unit = (key: string, cycle = false) => ({ key, dates: periodUnitDates(key, cycle) });

describe('stripWeeks', () => {
  it('puts every day once, under its weekday, months joined in the week they share', () => {
    const units = ['2026-01', '2026-02', '2026-03', '2026-04'].map(k => unit(k));
    const weeks = stripWeeks(units);
    expect(weeks.flatMap(w => w.days).filter(Boolean)).toEqual(units.flatMap(u => u.dates));
    // 1 Jan 2026 is a Thursday; 31 Mar (Tue) and 1 Apr (Wed) share a week
    expect(weeks[0].days.slice(0, 5)).toEqual([null, null, null, null, '2026-01-01']);
    expect(weeks.find(w => w.startsUnit === '2026-04')!.days.slice(2, 4)).toEqual(['2026-03-31', '2026-04-01']);
  });

  it('pay cycles start on the 25th', () => {
    expect(stripWeeks([unit('2026-01', true)])[0]).toEqual({ startsUnit: '2026-01', days: ['2026-01-25', '2026-01-26', '2026-01-27', '2026-01-28', '2026-01-29', '2026-01-30', '2026-01-31'] });
  });

  it('picked months that are not neighbours leave no empty weeks and never share a column', () => {
    const units = [unit('2026-01'), unit('2026-06')];
    const weeks = stripWeeks(units);
    expect(weeks.every(w => w.days.some(Boolean))).toBe(true);
    expect(weeks.find(w => w.startsUnit === '2026-06')!.days).toEqual([null, '2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-05', '2026-06-06']);
    expect(weeks.flatMap(w => w.days).filter(Boolean)).toHaveLength(61);
  });
});

describe('stripBlocks', () => {
  const months = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `${2025 + Math.floor((i + 6) / 12)}-${String(((i + 6) % 12) + 1).padStart(2, '0')}`, dates: [] }));
  it('up to 12 units: one strip, even across New Year; past that one per year', () => {
    expect(stripBlocks(months(12)).map(b => b.units.length)).toEqual([12]);
    expect(stripBlocks(months(13)).map(b => [b.year, b.units.length])).toEqual([['2025', 6], ['2026', 7]]);
  });
});
