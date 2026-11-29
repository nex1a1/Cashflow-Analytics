// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import FixedCostPicker, { type FixedChoice } from '../FixedCostPicker';
import type { Category, TransactionDisplay } from '@/types';

// A chosen item with no rows in the viewed period is listed only if it had rows before it.
// Before its first row, unchecking would set until = that start and wipe the item from every period.
const row = (date: string, description: string) =>
  ({ id: date + description, date, description, amount: 750, category_id: 'ai', category: 'AI', group_type: 'expense', allocation_type: 'need' }) as unknown as TransactionDisplay;
const rows = [row('2026-08-02', 'gemini pro'), row('2026-09-02', 'gemini pro')];
const choice: FixedChoice = { categories: [], items: ['ai|gemini pro'], until: {} };

let root: Root | null = null;
afterEach(() => { act(() => root?.unmount()); root = null; document.body.innerHTML = ''; });

function render(range: { start: string; end: string }) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  root = createRoot(el);
  act(() => root!.render(
    <FixedCostPicker rows={rows} range={range} autoCategoryIds={new Set()} catById={new Map([['ai', { id: 'ai', name: 'AI' } as Category]])} choice={choice} onChange={() => {}} />,
  ));
  return el.textContent ?? '';
}

describe('FixedCostPicker', () => {
  it('hides a chosen item in a period before its first row', () => {
    expect(render({ start: '2025-06-01', end: '2025-06-30' })).not.toContain('AI');
  });

  it('still lists it after its last row (a bill not logged yet)', () => {
    expect(render({ start: '2026-11-25', end: '2026-12-24' })).toContain('AI');
  });
});
