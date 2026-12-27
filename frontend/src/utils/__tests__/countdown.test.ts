import { describe, it, expect } from 'vitest';
import { addMonthsClamped, countdownStatus, daysBetween, groupCountdowns, horizonDays, markedDone, monthsLabel, occurrencesWithin, rangeProblem, rangesWithin, roughSpan, type CountdownEvent } from '../countdown';

const ev = (id: string, date: string, repeat: CountdownEvent['repeat'] = 'none', pinned = false): CountdownEvent =>
  ({ id, title: id, date, repeat, icon: null, color: null, note: null, pinned, everyMonths: null, endDate: null, doneThrough: null, isTask: false });
const job = (id: string, lastDone: string, everyMonths: number): CountdownEvent => ({ ...ev(id, lastDone), everyMonths });
const range = (id: string, date: string, endDate: string, repeat: CountdownEvent['repeat'] = 'none'): CountdownEvent => ({ ...ev(id, date, repeat), endDate });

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
    ], today, 365);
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

  it('a range counts to its first day, then to its last, and a yearly one rolls on only after that', () => {
    const tax = range('tax', '2027-01-01', '2027-04-08', 'yearly');
    const at = (e: CountdownEvent, today: string) => { const { target, days, span } = countdownStatus(e, today); return [target, days, span?.open]; };
    expect(at(tax, '2026-12-27')).toEqual(['2027-01-01', 5, false]);
    expect(at(tax, '2027-01-01')).toEqual(['2027-04-08', 97, true]);
    expect(at(tax, '2027-04-08')).toEqual(['2027-04-08', 0, true]);
    expect(at(tax, '2027-04-09')).toEqual(['2028-01-01', 267, false]);
    expect(at(tax, '2029-02-01')).toEqual(['2029-04-08', 66, true]);
    // across New Year: January still belongs to the round that began in December
    const trip = range('trip', '2026-12-28', '2027-01-04', 'yearly');
    expect(at(trip, '2028-01-02')).toEqual(['2028-01-04', 2, true]);
    expect(at(trip, '2028-01-05')).toEqual(['2028-12-28', 358, false]);
    // one-off: past once it has ended
    expect(at(range('once', '2026-12-01', '2026-12-10'), '2026-12-12')).toEqual(['2026-12-10', -2, false]);
  });

  it('keeps a running range on the axis however long it is, and refuses impossible ones', () => {
    const g = groupCountdowns([range('long', '2026-01-01', '2029-01-01'), range('later', '2028-01-01', '2028-02-01')], '2026-12-01', 365);
    expect([g.soon.map(r => r.event.id), g.far.map(r => r.event.id)]).toEqual([['long'], ['later']]);
    expect(rangeProblem('2027-01-01', '2027-01-01', false)).toMatch(/หลังวันเริ่ม/);
    expect(rangeProblem('2027-01-01', '2028-01-01', true)).toMatch(/1 ปี/);
    expect(rangeProblem('2027-01-01', '2028-01-01', false)).toBeNull();
  });

  it('a round marked done early hands over to the next one, until its own end has passed', () => {
    const done = (e: CountdownEvent, today: string) => ({ ...e, ...markedDone({ event: { ...e, isTask: true }, status: countdownStatus(e, today) }, today) });
    const at = (e: CountdownEvent, today: string) => { const { target, days, skipped } = countdownStatus(e, today); return [target, days, !!skipped]; };
    const tax = done(range('tax', '2027-01-01', '2027-04-08', 'yearly'), '2027-02-01');
    expect(tax.doneThrough).toBe('2027-04-08');
    expect(at(tax, '2027-02-01')).toEqual(['2028-01-01', 334, true]);
    expect(at(tax, '2027-04-09')).toEqual(['2028-01-01', 267, false]); // the mark has run out by itself
    expect(at(tax, '2028-01-02')).toEqual(['2028-04-08', 97, false]);
    expect(at(done(ev('card', '2026-12-31', 'monthly'), '2027-02-10'), '2027-02-10')).toEqual(['2027-03-31', 49, true]);
    expect(at(done(ev('act', '2027-10-13', 'yearly'), '2027-08-01'), '2027-08-01')).toEqual(['2028-10-13', 439, true]); // first round
    expect(at(done(ev('due', '2027-01-25', 'monthly'), '2027-01-25'), '2027-01-25')).toEqual(['2027-02-25', 31, true]); // on the day itself
    expect(done(job('oil', '2026-11-28', 3), '2027-01-05').date).toBe('2027-01-05');
  });

  it('offers no mark for a one-off, an event that just passes, a job done today, or a round already marked', () => {
    const mark = (e: CountdownEvent) => markedDone({ event: e, status: countdownStatus(e, '2027-02-01') }, '2027-02-01');
    expect(mark({ ...ev('once', '2027-03-01'), isTask: true })).toBeNull();
    expect(mark(ev('birthday', '2027-03-18', 'yearly'))).toBeNull();
    expect(mark({ ...ev('card', '2027-01-25', 'monthly'), isTask: true })).toEqual({ doneThrough: '2027-02-25' });
    expect(mark(job('oil', '2027-02-01', 3))).toBeNull();
    expect(mark({ ...ev('card', '2027-01-25', 'monthly'), isTask: true, doneThrough: '2027-02-25' })).toBeNull();
  });

  it('looks as far ahead as asked, with every round of a yearly range', () => {
    expect([horizonDays('2026-12-27', 12), horizonDays('2026-12-27', 36)]).toEqual([365, 1096]);
    expect([monthsLabel(9), monthsLabel(12), monthsLabel(18)]).toEqual(['9 เดือน', '1 ปี', '1 ปี 6 เดือน']);
    expect(groupCountdowns([ev('car', '2028-03-18')], '2026-12-27', 1096).soon).toHaveLength(1);
    const tax = range('tax', '2027-01-01', '2027-04-08', 'yearly');
    expect(rangesWithin(tax, '2027-02-01', 1096).map(r => r.start)).toEqual(['2027-01-01', '2028-01-01', '2029-01-01', '2030-01-01']);
    expect(rangesWithin(range('once', '2026-01-01', '2026-02-01'), '2027-02-01', 1096)).toEqual([]);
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

