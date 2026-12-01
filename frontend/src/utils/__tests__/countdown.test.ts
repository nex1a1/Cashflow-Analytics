import { describe, it, expect } from 'vitest';
import { addMonthsClamped, countdownStatus, cycleProgress, daysBetween, formatSpan, groupCountdowns, occurrencesWithin, type CountdownEvent } from '../countdown';

const ev = (id: string, date: string, repeat: CountdownEvent['repeat'] = 'none', pinned = false): CountdownEvent =>
  ({ id, title: id, date, repeat, icon: null, color: null, note: null, pinned });

describe('countdown date maths', () => {
  it('counts whole days across months, years and leap days', () => {
    expect(daysBetween('2026-12-01', '2026-12-25')).toBe(24);
    expect(daysBetween('2026-12-25', '2026-12-01')).toBe(-24);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
  });

  it('adds months from the anchor day, clamping to short months', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonthsClamped('2026-01-31', 2)).toBe('2026-03-31'); // back to 31, not stuck at 28
    expect(addMonthsClamped('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonthsClamped('2026-11-15', 3)).toBe('2027-02-15');
    expect(addMonthsClamped('2020-02-29', 12)).toBe('2021-02-28');
  });

  it('a one-off event counts down, then up once passed', () => {
    expect(countdownStatus(ev('a', '2026-12-25'), '2026-12-01')).toEqual({ target: '2026-12-25', days: 24, round: null });
    expect(countdownStatus(ev('a', '2026-12-01'), '2026-12-01').days).toBe(0);
    expect(countdownStatus(ev('a', '2025-12-01'), '2026-12-01').days).toBe(-365);
  });

  it('a yearly event rolls to its next anniversary and numbers it', () => {
    expect(countdownStatus(ev('b', '2020-12-25', 'yearly'), '2026-12-01')).toEqual({ target: '2026-12-25', days: 24, round: 6 });
    expect(countdownStatus(ev('b', '2020-11-30', 'yearly'), '2026-12-01')).toEqual({ target: '2027-11-30', days: 364, round: 7 });
    expect(countdownStatus(ev('b', '2020-12-01', 'yearly'), '2026-12-01')).toEqual({ target: '2026-12-01', days: 0, round: 6 });
    // born on 29 Feb: 28 Feb in a non-leap year
    expect(countdownStatus(ev('b', '2024-02-29', 'yearly'), '2026-12-01').target).toBe('2027-02-28');
    // anchor still ahead: count to the anchor itself
    expect(countdownStatus(ev('b', '2027-03-01', 'yearly'), '2026-12-01')).toEqual({ target: '2027-03-01', days: 90, round: 0 });
  });

  it('a monthly event rolls to the next month day, clamped', () => {
    expect(countdownStatus(ev('c', '2026-01-31', 'monthly'), '2026-12-01').target).toBe('2026-12-31');
    expect(countdownStatus(ev('c', '2026-01-31', 'monthly'), '2027-02-10').target).toBe('2027-02-28');
    expect(countdownStatus(ev('c', '2026-01-05', 'monthly'), '2026-12-06')).toEqual({ target: '2027-01-05', days: 30, round: 12 });
  });

  it('writes a span as years, months and days', () => {
    expect(formatSpan('2026-12-01', '2028-02-15')).toBe('1 ปี 2 เดือน 14 วัน');
    expect(formatSpan('2026-01-31', '2026-03-01')).toBe('1 เดือน 1 วัน');
    expect(formatSpan('2026-12-01', '2026-12-01')).toBe('');
  });

  it('groups upcoming and past, and features a pinned event first', () => {
    const today = '2026-12-01';
    const events = [ev('past', '2026-11-01'), ev('far', '2027-06-01'), ev('near', '2026-12-05'), ev('older', '2025-01-01', 'none', true)];
    const g = groupCountdowns(events, today);
    expect(g.upcoming.map(r => r.event.id)).toEqual(['near', 'far']);
    expect(g.past.map(r => r.event.id)).toEqual(['past', 'older']);
    expect(g.featured?.event.id).toBe('older');
    expect(groupCountdowns(events.slice(0, 3), today).featured?.event.id).toBe('near');
  });

  it('measures how far through its round a repeating event is', () => {
    // previous round 2026-01-05, next 2027-01-05 (365 days), 30 left
    expect(cycleProgress(ev('y', '2020-01-05', 'yearly'), '2026-12-06')).toBeCloseTo(1 - 30 / 365);
    expect(cycleProgress(ev('y', '2020-12-06', 'yearly'), '2026-12-06')).toBe(1);
    expect(cycleProgress(ev('n', '2027-01-05'), '2026-12-06')).toBeNull();
    expect(cycleProgress(ev('f', '2027-01-05', 'yearly'), '2026-12-06')).toBeNull(); // anchor still ahead
  });

  it('lists every landing inside the horizon', () => {
    expect(occurrencesWithin(ev('m', '2026-01-31', 'monthly'), '2026-12-01', 90)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    expect(occurrencesWithin(ev('y', '2020-12-25', 'yearly'), '2026-12-01', 365)).toEqual(['2026-12-25']);
    expect(occurrencesWithin(ev('p', '2026-11-01'), '2026-12-01', 365)).toEqual([]);
    expect(occurrencesWithin(ev('far', '2028-01-01'), '2026-12-01', 365)).toEqual([]);
  });
});

