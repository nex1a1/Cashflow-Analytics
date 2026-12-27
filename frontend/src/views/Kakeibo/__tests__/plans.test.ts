import { describe, expect, it } from 'vitest';
import { parseFourChoice, parseGoal, parsePlans } from '../plans';

describe('Kakeibo plans', () => {
  it('parsePlans keeps valid fields and drops junk', () => {
    expect(parsePlans(undefined)).toEqual({});
    expect(parsePlans({ '2026-10': { goal: 500_000, intent: 'x', kept: 'partly', weeks: { '2026-10-01': 'a', '2026-10-04': 5 } }, '2026-11': 'oops' }))
      .toEqual({ '2026-10': { goal: 500_000, intent: 'x', kept: 'partly', weeks: { '2026-10-01': 'a' } } });
    expect(parsePlans({ '2026-10': { goal: -5, kept: 'maybe' }, '2026-11': { goal: 1.5 } })).toEqual({ '2026-10': {}, '2026-11': {} });
  });
  it('parseGoal reads baht into satang; blank = default, unreadable = null', () => {
    expect(parseGoal('5,000')).toBe(500_000);
    expect(parseGoal('฿ 1234.56')).toBe(123_456);
    expect(parseGoal('0')).toBe(0);
    expect(parseGoal(' ')).toBeUndefined();
    for (const bad of ['-5', 'ห้าพัน', '1.234', '1e5']) expect(parseGoal(bad)).toBeNull();
  });
  it('parseFourChoice keeps only the two kinds the user can pick', () => {
    expect(parseFourChoice({ a: 'culture', b: 'unexpected', c: 'need', d: 1 })).toEqual({ a: 'culture', b: 'unexpected' });
    expect(parseFourChoice(null)).toEqual({});
  });
});
