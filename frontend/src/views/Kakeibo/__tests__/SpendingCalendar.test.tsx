// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import SpendingCalendar from '../SpendingCalendar';

const WORK = { id: 'dt-work', name: 'workday', label: 'วันทำงาน', color: '#3B82F6' };
const HOL = { id: 'dt-hol', name: 'holiday', label: 'วันหยุด', color: '#F59E0B' };
const OT = { id: 'dt-ot', name: 'ot', label: 'โอที', color: '#10B981' };

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = (props: Partial<Parameters<typeof SpendingCalendar>[0]> = {}) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<SpendingCalendar rows={[]} period="2026-10" dayTypes={{}} dayTypeConfig={[WORK, HOL, OT]} onSelectDate={() => {}} {...props} />));
};
const day = (iso: string) => container!.querySelector<HTMLElement>(`[data-day="${iso}"]`)!;
const card = () => document.querySelector<HTMLElement>('[data-hover-card]');
const over = (el: Element) => act(() => { el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 14, 12)); // 14 Oct 2026
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  vi.useRealTimers();
});

describe('SpendingCalendar — hover card', () => {
  const row = (date: string, category_id: string, amount: number) => ({ date, amount, group_type: 'expense', category_id, category: category_id });

  it('compares the day with the period average, marks plan days, and closes when the pointer leaves', () => {
    // average = days so far (1–14 Oct): 1,400 / 14 = ฿100/day; the planned 20 Oct row is left out of it
    mount({ rows: [row('2026-10-02', 'c-food', 1400), row('2026-10-20', 'c-food', 3100)] });
    over(day('2026-10-20'));
    expect(card()!.textContent).toContain('ล่วงหน้า');
    expect(card()!.textContent).toContain('รายจ่ายที่ลงไว้');
    expect(card()!.textContent).toContain('สูงกว่าเฉลี่ย ฿3,000 (฿100/วัน)');
    over(day('2026-10-03'));
    expect(card()!.textContent).toContain('ไม่มีรายจ่าย');
    expect(card()!.querySelector('ul')).toBeNull();
    act(() => { day('2026-10-03').closest('[role="row"]')!.parentElement!.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })); });
    expect(card()).toBeNull();
  });

  it('a day opens on click; arrow keys walk the days from one Tab stop', () => {
    const onSelectDate = vi.fn();
    mount({ onSelectDate });
    act(() => day('2026-10-02').click());
    expect(onSelectDate).toHaveBeenCalledWith('2026-10-02');
    expect([...container!.querySelectorAll<HTMLElement>('[data-day][tabindex="0"]')].map((el) => el.dataset.day)).toEqual(['2026-10-14']); // today
    const press = (key: string) => act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
    act(() => day('2026-10-14').focus());
    press('ArrowDown');
    expect((document.activeElement as HTMLElement).dataset.day).toBe('2026-10-21');
    press('ArrowLeft');
    expect((document.activeElement as HTMLElement).dataset.day).toBe('2026-10-20');
  });

});

