// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import CalendarDayCell, { CalendarDayCellProps } from '../CalendarDayCell';
import { click } from '@/test-utils/dom';
import { DAY_TYPES, tx } from '../../__tests__/fixtures';
import type { TransactionDisplay } from '@/types';

let root: Root | null = null;
let container: HTMLElement | null = null;

const props = (over: Partial<CalendarDayCellProps> = {}): CalendarDayCellProps => ({
  day: 9,
  dateStr: '2026-10-09',
  isToday: false,
  isWeekend: false,
  dayTypeConfig: DAY_TYPES,
  dayType: 'dt_work',
  handleDayTypeChange: vi.fn(),
  onSelectDate: vi.fn(),
  ...over,
});

const mount = (p: CalendarDayCellProps) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<CalendarDayCell {...p} />));
  return p;
};
const popover = () => container!.querySelector<HTMLElement>('[role="dialog"]');
const data = (items: TransactionDisplay[] = [], incItems: TransactionDisplay[] = []) => ({
  exp: items.filter(i => i.group_type !== 'savings').reduce((s, i) => s + i.amount, 0),
  inc: incItems.reduce((s, i) => s + i.amount, 0),
  items,
  incItems,
});
const exps = (n: number, amount = 100) => Array.from({ length: n }, (_, i) => tx(`e${i}`, '2026-10-09', amount, { description: `จ่าย${i}` }));

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  document.body.innerHTML = '';
  root = null; container = null;
});

describe('CalendarDayCell "+N" popover', () => {
  const open = (p: CalendarDayCellProps) => {
    mount(p);
    click(container!.querySelector('button[aria-haspopup="dialog"]'));
  };

  it('a savings sell in the list reads −500.00 in green', () => {
    const items = [...exps(4), tx('s', '2026-10-09', -500, { description: 'ขายทอง', group_type: 'savings' })];
    open(props({ data: data(items) }));
    const li = [...popover()!.querySelectorAll('li')].find(l => l.textContent!.includes('ขายทอง'))!;
    expect(li.lastElementChild!.textContent).toBe('−500.00');
    expect(li.lastElementChild!.classList.contains('text-savings')).toBe(true);
  });

});

