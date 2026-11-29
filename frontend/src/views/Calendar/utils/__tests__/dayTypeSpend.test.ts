import { describe, it, expect } from 'vitest';
import { averageSpendByDayType } from '../dayTypeSpend';
import { periodUnitDates } from '@/utils/dateHelpers';
import { DAY_TYPES } from '../../__tests__/fixtures';

const NOV = periodUnitDates('2026-11', false); // 1 Nov 2026 is a Sunday

describe('averageSpendByDayType', () => {
  it('averages only days up to today, by marked type or the weekday default', () => {
    // 1 Sun (holiday by default), 2 Mon marked OT, 3 Tue + 4 Wed workdays; 5 Nov onward is still to come
    const exp = { '2026-11-01': 300, '2026-11-02': 1000, '2026-11-03': 100, '2026-11-04': 201.01, '2026-11-05': 9999 };
    const r = averageSpendByDayType(NOV, '2026-11-04', exp, { '2026-11-02': 'dt_ot' }, DAY_TYPES);
    expect(r.byType).toEqual([
      { id: 'dt_work', label: 'ทำงาน', color: '#3B82F6', days: 2, avg: 150.51 }, // 301.01 / 2 = 150.505, rounded to the satang
      { id: 'dt_off', label: 'หยุด', color: '#F59E0B', days: 1, avg: 300 },
      { id: 'dt_ot', label: 'โอที', color: '#10B981', days: 1, avg: 1000 },
    ]);
    expect(r.overall).toEqual({ days: 4, avg: 400.25 }); // 1601.01 / 4
  });

  it('a period still to come has no days and no averages', () => {
    expect(averageSpendByDayType(NOV, '2026-10-31', {}, {}, DAY_TYPES)).toEqual({ byType: [], overall: { days: 0, avg: 0 } });
  });
});
