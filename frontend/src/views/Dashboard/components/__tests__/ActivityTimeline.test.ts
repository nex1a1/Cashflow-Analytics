import { describe, it, expect } from 'vitest';
import {
  getExpenseLevel,
  buildStripWeeks,
  stripRange,
} from '../ActivityTimeline';

describe('ActivityTimeline helpers and thermal engine', () => {
  describe('getExpenseLevel', () => {
    it('returns 0 for zero or negative amount', () => {
      expect(getExpenseLevel(0, 1000)).toBe(0);
      expect(getExpenseLevel(-100, 1000)).toBe(0);
    });

    it('returns levels 1 through 6 proportionally', () => {
      const threshold = 600;
      expect(getExpenseLevel(50, threshold)).toBe(1);  // 50/600 = 1/12 <= 1/6 -> 1
      expect(getExpenseLevel(100, threshold)).toBe(1); // 100/600 = 1/6 -> 1
      expect(getExpenseLevel(150, threshold)).toBe(2); // 150/600 = 1/4 <= 2/6 -> 2
      expect(getExpenseLevel(200, threshold)).toBe(2); // 200/600 = 2/6 -> 2
      expect(getExpenseLevel(300, threshold)).toBe(3); // 300/600 = 3/6 -> 3
      expect(getExpenseLevel(400, threshold)).toBe(4); // 400/600 = 4/6 -> 4
      expect(getExpenseLevel(500, threshold)).toBe(5); // 500/600 = 5/6 -> 5
      expect(getExpenseLevel(600, threshold)).toBe(6); // 600/600 = 1 -> 6
      expect(getExpenseLevel(1200, threshold)).toBe(6); // > 600 -> 6
    });
  });

  it('stripRange: 11 months before the period’s last month; a single month or cycle also gets the month after it', () => {
    expect(stripRange('2026-11-01', '2026-11-30', true)).toEqual({ start: '2025-12-01', end: '2026-12-31' });
    // a pay cycle ending 24 Nov: still to the end of December
    expect(stripRange('2026-10-25', '2026-11-24', true)).toEqual({ start: '2025-12-01', end: '2026-12-31' });
    // December rolls into next year
    expect(stripRange('2026-12-01', '2026-12-31', true).end).toBe('2027-01-31');
    // a quarter / half / year is drawn as itself: 2027 with plans only in Jan–Mar shows just those 3 months
    expect(stripRange('2026-01-01', '2026-06-30', false)).toEqual({ start: '2026-01-01', end: '2026-06-30' });
    expect(stripRange('2027-01-01', '2027-03-28', false)).toEqual({ start: '2027-01-01', end: '2027-03-28' });
    // "all" from mid-2025: starts at the first day, not 11 months back
    expect(stripRange('2025-06-10', '2027-03-31', false)).toEqual({ start: '2025-06-10', end: '2027-03-31' });
    // records start mid-June 2025: year 2025 (trimmed to June) doesn't reach back to Dec 2024
    expect(stripRange('2025-06-01', '2025-12-31', false, '2025-06-14')).toEqual({ start: '2025-06-01', end: '2025-12-31' });
    // a single month stops its padding at the first recorded month
    expect(stripRange('2025-09-01', '2025-09-30', true, '2025-06-14')).toEqual({ start: '2025-06-01', end: '2025-10-31' });
  });

  it('buildStripWeeks: Sunday-first weeks from the start’s week to the end day, nothing after it', () => {
    const weeks = buildStripWeeks('2025-12-01', '2026-12-31'); // Mon → Thu
    expect(weeks[0].days[0]).toBe('2025-11-30'); // the Sunday of the first week
    expect(weeks.at(-1)!.days).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null]);
    expect(weeks.filter(w => w.monthLabel === 'มิ.ย. 26')).toHaveLength(1);
  });
});
