// @vitest-environment jsdom
import type { Mock } from 'vitest';
type AnyMock = Mock<(...args: any[]) => any>;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import CategorySelect, { CategorySelectProps } from '../CategorySelect';
import { click } from '@/test-utils/dom';
import type { Category, CashflowGroup, FrequentItem, TransactionDisplay } from '@/types';

// jsdom has no layout: the trigger's rectangle is stubbed, the viewport is jsdom's 1024 x 768.
type Rect = { left: number; top: number; width: number; height: number };
let rect: Rect;
let root: Root;
let host: HTMLDivElement;
let onChange: AnyMock;
let windowKey: AnyMock;
let scrollIntoView: AnyMock;

const cat = (id: string, name: string, type: Category['type'], group: string | null, order: number, color = '#3B82F6'): Category =>
  ({ id, name, type, cashflowGroup: group, order_index: order, color, icon: 'tag' });
const CATS: Category[] = [
  cat('e1', 'ค่ากิน', 'expense', 'gv', 1, '#FF8800'),
  cat('e2', 'ค่าเดินทาง', 'expense', 'gv', 2),
  cat('e3', 'ค่าเช่า', 'expense', 'gf', 1),
  cat('e4', 'ไม่มีกลุ่ม', 'expense', null, 1),
  cat('i1', 'เงินเดือน', 'income', 'gi', 1),
  cat('s1', 'กองทุน', 'savings', 'gs', 1),
];
const grp = (id: string, name: string, type: CashflowGroup['type'], order: number): CashflowGroup =>
  ({ id, name, type, allocation_type: null, order_index: order, icon: 'folder', color: '#888888' });
const GROUPS: CashflowGroup[] = [grp('gv', 'ผันแปร', 'expense', 2), grp('gf', 'ประจำ', 'expense', 1), grp('gi', 'รายได้', 'income', 1), grp('gs', 'ออมเงิน', 'savings', 1)];
const freq = (categoryId: string): FrequentItem => ({ categoryId, categoryName: '', description: 'x', amount: 1, allocation_type: null, count: 1, lastDate: '2026-10-01' });

const render = (p: Partial<CategorySelectProps> = {}) =>
  act(() => root.render(<CategorySelect onChange={onChange} categories={CATS} cashflowGroups={GROUPS} type="expense" {...p} />));

beforeEach(() => {
  rect = { left: 100, top: 100, width: 320, height: 36 };
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({
    ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}),
  }));
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView as unknown as typeof Element.prototype.scrollIntoView;
  onChange = vi.fn();
  windowKey = vi.fn();
  window.addEventListener('keydown', windowKey);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  window.removeEventListener('keydown', windowKey);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const trigger = () => host.querySelector<HTMLButtonElement>('button')!;
const quick = () => [...document.querySelectorAll<HTMLButtonElement>('.flex-wrap button')];
const open = () => click(trigger());

describe('CategorySelect — quick picks follow their inputs', () => {
  const picks = () => quick().map(b => b.textContent);
  const t = (category_id: string) => ({ id: Math.random().toString(), category_id } as unknown as TransactionDisplay);

  it('a category used twice appears once', () => {
    render({ frequentItems: [freq('e3'), freq('e3'), freq('e1')] });
    open();
    expect(picks()).toEqual(['ค่าเช่า', 'ค่ากิน']);
  });

  it('the transaction fallback assumes expenses when no type is given, and shows at most five', () => {
    const many: Category[] = Array.from({ length: 8 }, (_, i) => cat(`m${i}`, `หมวด${i}`, 'expense', 'gv', i));
    render({ type: undefined, categories: [...many, CATS[4]], transactions: [...many.map(m => t(m.id)), t('i1'), t('i1'), t('i1')] });
    open();
    expect(picks()).toHaveLength(5);
    expect(picks()).not.toContain('เงินเดือน'); // income has the most rows, but the default type is expense
  });

});
