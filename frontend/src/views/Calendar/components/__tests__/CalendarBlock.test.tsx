// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import CalendarBlock, { CalendarBlockProps } from '../CalendarBlock';
import { periodUnitDates } from '@/utils/dateHelpers';
import { DAY_TYPES } from '../../__tests__/fixtures';

let root: Root | null = null;
let container: HTMLElement | null = null;

const NOV = periodUnitDates('2026-11', false); // 1 พ.ย. 2026 = Sunday, 30 days

const props = (over: Partial<CalendarBlockProps> = {}): CalendarBlockProps => ({
  dates: NOV,
  title: 'พฤศจิกายน 2026',
  firstDayOfMonth: 0,
  suffixDaysCount: 5,
  monthInc: 0,
  monthExp: 0,
  monthNet: 0,
  monthSav: 0,
  calendarData: {},
  dayTypes: {},
  dayTypeConfig: DAY_TYPES,
  dayTypeCounts: {},
  handleDayTypeChange: vi.fn(),
  onSelectDate: vi.fn(),
  excludedCategoryIds: new Set(),
  toggleCategory: vi.fn(),
  maxDailyExpense: 0,
  ...over,
});

const mount = (p: CalendarBlockProps) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<CalendarBlock {...p} />));
  return p;
};
const pills = () => [...container!.querySelectorAll<HTMLElement>('h2 + div > span')];
const pill = (prefix: string) => pills().find(p => p.textContent!.startsWith(prefix));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 10, 9, 12));
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  document.body.innerHTML = '';
  root = null; container = null;
  vi.useRealTimers();
});

describe('CalendarBlock header', () => {

  it('income, expense and a positive balance in green', () => {
    mount(props({ monthInc: 10000, monthExp: 4000, monthNet: 6000 }));
    expect(pill('▲')!.textContent).toBe('▲ ฿10,000.00');
    expect(pill('▼')!.textContent).toBe('▼ ฿4,000.00');
    expect(pill('คงเหลือ')!.textContent).toBe('คงเหลือ ฿6,000.00');
    expect(pill('คงเหลือ')!.classList.contains('text-income')).toBe(true);
  });

  it('a deficit reads −฿ in danger red', () => {
    mount(props({ monthExp: 500, monthNet: -500 }));
    expect(pill('▲')).toBeUndefined();
    expect(pill('คงเหลือ')!.textContent).toBe('คงเหลือ −฿500.00');
    expect(pill('คงเหลือ')!.classList.contains('text-danger')).toBe(true);
  });

  it('a zero balance after spending everything is green', () => {
    mount(props({ monthInc: 100, monthExp: 100, monthNet: 0 }));
    expect(pill('คงเหลือ')!.textContent).toBe('คงเหลือ ฿0.00');
    expect(pill('คงเหลือ')!.classList.contains('text-income')).toBe(true);
  });

  it('income only still shows the balance', () => {
    mount(props({ monthInc: 100, monthNet: 100 }));
    expect(pill('▼')).toBeUndefined();
    expect(pill('คงเหลือ')).toBeDefined();
  });

  it('net invested shows inside the balance; net sells read −฿', () => {
    mount(props({ monthSav: 1500 }));
    expect(pill('ในนี้')!.textContent).toBe('ในนี้ลงทุน/ออม ฿1,500.00');
    act(() => root!.render(<CalendarBlock {...props({ monthSav: -200 })} />));
    expect(pill('ในนี้')!.textContent).toBe('ในนี้ลงทุน/ออม −฿200.00');
  });

});
