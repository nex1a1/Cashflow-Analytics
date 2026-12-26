import { describe, it, expect } from 'vitest';
import { addMonthsClamped, countdownStatus, daysBetween, groupCountdowns, occurrencesWithin, roughSpan, type CountdownEvent } from '../countdown';

const ev = (id: string, date: string, repeat: CountdownEvent['repeat'] = 'none', pinned = false): CountdownEvent =>
  ({ id, title: id, date, repeat, icon: null, color: null, note: null, pinned, everyMonths: null });
const job = (id: string, lastDone: string, everyMonths: number): CountdownEvent => ({ ...ev(id, lastDone), everyMonths });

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

  it('puts every event in one list: pinned, overdue, the next year, further out, past', () => {
    const today = '2026-12-01';
    const g = groupCountdowns([
      ev('past', '2026-11-01'), ev('older', '2025-01-01'), ev('yearOut', '2027-12-01'), ev('beyond', '2027-12-02'), ev('idCard', '2034-03-17'),
      ev('near', '2026-12-05'), ev('today', today), ev('pay', '2026-01-25', 'monthly'),
      job('late', '2026-08-01', 3), job('later', '2026-01-01', 3), ev('pin', '2030-01-01', 'none', true), ev('pinPast', '2020-01-01', 'none', true),
    ], today);
    const ids = Object.fromEntries(Object.entries(g).map(([k, rows]) => [k, rows.map(r => r.event.id)]));
    expect(ids).toEqual({
      pinned: ['pinPast', 'pin'], overdue: ['later', 'late'], soon: ['today', 'near', 'pay', 'yearOut'],
      far: ['beyond', 'idCard'], past: ['past', 'older'],
    });
  });

  it('an every-N-months job is due N months after it was last done and stays overdue until done again', () => {
    expect(countdownStatus(job('scale', '2026-12-05', 6), '2026-12-26')).toEqual({ target: '2027-06-05', days: 161, round: null });
    expect(countdownStatus(job('oil', '2026-08-31', 3), '2026-12-01')).toEqual({ target: '2026-11-30', days: -1, round: null });
    expect(countdownStatus(job('oil', '2026-08-31', 3), '2027-12-01').days).toBe(-366); // never rolls on by itself
    expect(occurrencesWithin(job('m', '2026-12-01', 1), '2026-12-01', 365)).toEqual(['2027-01-01']);
  });

  it('gives a rough span in whole months from three months on, either direction', () => {
    expect(roughSpan('2026-12-26', '2034-03-17')).toBe('7 ปี 2 เดือน');
    expect(roughSpan('2026-12-26', '2025-12-11')).toBe('1 ปี');
    expect(roughSpan('2026-12-26', '2027-03-18')).toBe('');
  });

  it('lists every landing inside the horizon', () => {
    expect(occurrencesWithin(ev('m', '2026-01-31', 'monthly'), '2026-12-01', 90)).toEqual(['2026-12-31', '2027-01-31', '2027-02-28']);
    expect(occurrencesWithin(ev('y', '2020-12-25', 'yearly'), '2026-12-01', 365)).toEqual(['2026-12-25']);
    expect(occurrencesWithin(ev('p', '2026-11-01'), '2026-12-01', 365)).toEqual([]);
    expect(occurrencesWithin(ev('far', '2028-01-01'), '2026-12-01', 365)).toEqual([]);
  });
});

