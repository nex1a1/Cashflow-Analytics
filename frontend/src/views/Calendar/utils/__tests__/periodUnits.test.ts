import { describe, it, expect } from 'vitest';
import { periodUnitKeys, summarizeUnit } from '../periodUnits';
import { DAY_TYPES } from '../../__tests__/fixtures';
import type { Category } from '@/types';

const rows = [{ date: '2026-03-10' }, { date: '2026-05-24' }, { date: '2026-05-25' }];

describe('periodUnitKeys', () => {
  it('a month list keeps its months, oldest first', () => {
    expect(periodUnitKeys('2026-05,2026-01', [])).toEqual(['2026-01', '2026-05']);
  });

  it('ALL and years are trimmed to the units that have rows', () => {
    expect(periodUnitKeys('ALL', rows)).toEqual(['2026-03', '2026-04', '2026-05']);
    expect(periodUnitKeys('2026', rows)).toEqual(['2026-03', '2026-04', '2026-05']);
  });

  it('pay cycles key by the month pay day falls in (24 May is still the April cycle)', () => {
    expect(periodUnitKeys('cycle:ALL', rows)).toEqual(['2026-02', '2026-03', '2026-04', '2026-05']);
  });
});

describe('summarizeUnit', () => {
  it('day types count every day; averages, top categories and the peak use spend so far', () => {
    const dates = ['2026-11-01', '2026-11-02', '2026-11-03'];
    const expOn = { '2026-11-01': 100, '2026-11-02': 900, '2026-11-03': 0 };
    const typeOn = { '2026-11-01': 'dt_off', '2026-11-02': 'dt_work', '2026-11-03': 'dt_work' };
    const totals = { tInc: 5000, tExp: 1000, tNeed: 700, tWant: 300, tSav: 200 };
    const cats = { c_rent: { need: 700, want: 0, savings: 0 }, c_fun: { need: 0, want: 300, savings: 0 }, c_gold: { need: 0, want: 0, savings: 200 } };
    const catById = new Map([['c_rent', { id: 'c_rent', name: 'ค่าเช่า', color: '#111111' } as Category]]);
    const u = summarizeUnit({ key: '2026-11', dates }, totals, cats, expOn, typeOn, '2026-11-02', DAY_TYPES, catById);
    expect(u.dayTypes.map(d => [d.id, d.days, d.avg])).toEqual([['dt_work', 2, 900], ['dt_off', 1, 100]]);
    expect(u.topCats.map(c => [c.name, c.amount])).toEqual([['ค่าเช่า', 700], ['c_fun', 300]]);
    expect(u.peak).toEqual({ date: '2026-11-02', exp: 900 });
    expect([u.exp, u.inc, u.need, u.want, u.sav]).toEqual([1000, 5000, 700, 300, 200]);
  });
});
