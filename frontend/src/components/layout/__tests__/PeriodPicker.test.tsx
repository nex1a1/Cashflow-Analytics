// @vitest-environment jsdom
import type { Mock } from 'vitest';
type AnyMock = Mock<(...args: any[]) => any>;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import PeriodPicker, { PeriodPickerProps } from '../PeriodPicker';
import { click, q, byText } from '@/test-utils/dom';
import type { GroupedOptions } from '@/types';
import { cycleSpanLabel } from '@/utils/payCycle';

// "Today" is 8 Oct 2026: calendar month 2026-10, and pay cycle 2026-09 (25 Sep – 24 Oct, named after the salary month).
// Only Date is faked: a faked setTimeout would hang act().
const TODAY = new Date(2026, 9, 8, 12, 0, 0);

const yr = (months: string[], quarters: string[] = [], halves: string[] = []) => ({
  months: new Set(months), quarters: new Set(quarters), halves: new Set(halves),
});
// 2026 has data in Mar, Jul, Sep, Oct (halves: H1 only; quarters: Q1, Q3, Q4). 2025 has Nov, Dec and no quarter / half entries.
const OPTS: GroupedOptions = {
  yearsMap: {
    '2026': yr(['2026-03', '2026-07', '2026-09', '2026-10'], ['2026-Q1', '2026-Q3', '2026-Q4'], ['2026-H1']),
    '2025': yr(['2025-11', '2025-12']),
  },
  sortedYears: ['2026', '2025'],
};
const CYC = 'cycle:2026-09';

let root: Root;
let host: HTMLDivElement;
let setPeriod: AnyMock;

const render = (p: Partial<PeriodPickerProps> = {}) => {
  const props: PeriodPickerProps = { filterPeriod: '2026-10', setFilterPeriod: setPeriod, groupedOptions: OPTS, ...p };
  act(() => root.render(<PeriodPicker {...props} />));
};
/** render with the cycle switch allowed whenever the period is a cycle one, then open */
const openAt = (filterPeriod: string, p: Partial<PeriodPickerProps> = {}) => {
  render({ filterPeriod, allowCycle: filterPeriod.startsWith('cycle:'), ...p });
  open();
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
  setPeriod = vi.fn();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.useRealTimers();
});

const trigger = () => q<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
const open = () => click(trigger());
const btn = (label: string) => document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const dlgBtn = (text: string) => byText('[role="dialog"] button', text) as HTMLButtonElement | null;
const quickBtns = () => [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] .flex-1.text-center')];
const quickTexts = () => quickBtns().map(b => b.textContent);
const allBtn = () => dlgBtn('ดูข้อมูลทั้งหมด')!;
const spanOf = (from: string, to?: string) => cycleSpanLabel(from, to);

describe('PeriodPicker — trigger', () => {

  it('previous / next step one month, across a year boundary', () => {
    render({ filterPeriod: '2026-10' });
    click(btn('เดือนก่อนหน้า'));
    click(btn('เดือนถัดไป'));
    expect(setPeriod.mock.calls).toEqual([['2026-09'], ['2026-11']]);
    setPeriod.mockClear();
    render({ filterPeriod: '2026-01' });
    click(btn('เดือนก่อนหน้า'));
    render({ filterPeriod: '2026-12' });
    click(btn('เดือนถัดไป'));
    expect(setPeriod.mock.calls).toEqual([['2025-12'], ['2027-01']]);
  });

});

describe('PeriodPicker — เดี่ยว (single) mode', () => {

  it('quick row: this month, last month, whole year → the values the period uses', () => {
    openAt('2026-03');
    expect(quickTexts()).toEqual(['เดือนนี้', 'เดือนก่อน', 'ทั้งปี 2026']);
    click(quickBtns()[0]);
    click(trigger());
    click(quickBtns()[1]);
    click(trigger());
    click(quickBtns()[2]);
    expect(setPeriod.mock.calls).toEqual([['2026-10'], ['2026-09'], ['2026']]);
  });

  // [case, today, data, quick buttons offered, what "เดือนก่อน" selects]

  // [mode, whether the year that was open stays open when another one is expanded]

});

describe('PeriodPicker — pay-cycle mode (25–24)', () => {

  it('the steppers keep the cycle: prefix, and are disabled for ranges and ALL', () => {
    render({ filterPeriod: CYC, allowCycle: true });
    click(btn('รอบก่อนหน้า'));
    click(btn('รอบถัดไป'));
    expect(setPeriod.mock.calls).toEqual([['cycle:2026-08'], ['cycle:2026-10']]);
    for (const p of ['cycle:ALL', 'cycle:2026-01_2026-12', 'cycle:2026-03,2026-07']) {
      render({ filterPeriod: p, allowCycle: true });
      expect(btn('รอบก่อนหน้า').disabled).toBe(true);
      expect(btn('รอบถัดไป').disabled).toBe(true);
    }
  });

  it('quick row: this cycle / last cycle / whole cycle-year, each with its dates as the tooltip', () => {
    openAt(CYC);
    const [now, prev, year] = quickBtns();
    expect(quickTexts()).toEqual(['รอบนี้', 'รอบก่อน', 'ทั้งปี 2026']);
    expect(now.title).toBe('25 ก.ย. 26 – 24 ต.ค. 26 · 30 วัน');
    expect(prev.title).toBe(spanOf('2026-08'));
    expect(year.title).toBe('25 ม.ค. 26 – 24 ม.ค. 27 · 365 วัน');
    click(now); click(trigger()); click(quickBtns()[1]); click(trigger()); click(quickBtns()[2]);
    click(trigger()); click(allBtn());
    expect(setPeriod.mock.calls).toEqual([['cycle:2026-09'], ['cycle:2026-08'], ['cycle:2026-01_2026-12'], ['cycle:ALL']]);
  });

});
