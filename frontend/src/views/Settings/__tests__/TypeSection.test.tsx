// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import TypeSection, { type TypeSectionProps } from '../components/TypeSection';
import { click, key, q, type } from '@/test-utils/dom';
import { cat, grp } from './fixtures';

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = (el: ReactElement) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
};
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
});

beforeEach(() => { Element.prototype.scrollIntoView = vi.fn(); });

const FOOD = grp('g-food', { name: 'ค่ากิน', order_index: 1 });
const HOME = grp('g-home', { name: 'ค่าหอ/ที่พัก', order_index: 2 });
const EMPTY = grp('g-empty', { name: 'ว่าง', order_index: 3 });
const PAY = grp('g-pay', { name: 'เงินเดือน', type: 'income', order_index: 0 });
const CATS = [
  cat('tea', { name: 'ชา', cashflowGroup: 'g-food', order_index: 2 }),
  cat('rice', { name: 'ข้าว', cashflowGroup: 'g-food', order_index: 1 }),
  cat('power', { name: 'ค่าไฟ', cashflowGroup: 'g-home', order_index: 3 }),
];
let props: TypeSectionProps;
const show = (p: Partial<TypeSectionProps> = {}) => {
  props = {
    type: 'expense', title: 'รายจ่าย', icon: null, accentColor: 'orange', categories: CATS, cashflowGroups: [HOME, FOOD, PAY, EMPTY],
    counts: { rice: 1200, tea: 3 }, newCatId: null, newGroupId: null, onAddGroup: vi.fn(), onReorderGroups: vi.fn(), onChangeGroup: vi.fn(),
    onDeleteGroup: vi.fn(), onAddCategory: vi.fn(), onChangeCategory: vi.fn(async () => true), onDeleteCategory: vi.fn(), onReorderCategories: vi.fn(), ...p,
  };
  mount(<TypeSection {...props} />);
};
const names = () => [...container!.querySelectorAll<HTMLInputElement>('input[type="text"]')].map(i => i.value);
const btn = (label: string) => container!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const grip = (id: string) => q(`[data-grip="${id}"]`)!;

describe('TypeSection', () => {
  it('lists the groups of its type in order, each followed by its own categories', () => {
    show();
    expect(names()).toEqual(['ค่ากิน', 'ข้าว', 'ชา', 'ค่าหอ/ที่พัก', 'ค่าไฟ', 'ว่าง']);
  });

  it('counts are per category and summed per group', () => {
    show();
    expect(grip('g-food').parentElement!.textContent).toContain('1,203');
    expect(grip('tea').parentElement!.textContent).toContain('3');
  });

  it('only what nothing uses can be deleted, with two clicks', () => {
    show();
    expect(btn('ลบไม่ได้ มี 1,200 รายการใช้หมวดนี้: ข้าว').disabled).toBe(true);
    expect(btn('ลบไม่ได้ ต้องย้ายหรือลบหมวดในกลุ่มนี้ก่อน: ค่ากิน').disabled).toBe(true);
    click(btn('ลบหมวดหมู่: ค่าไฟ'));
    expect(props.onDeleteCategory).not.toHaveBeenCalled();
    click(btn('กดอีกครั้งเพื่อยืนยันลบ: ค่าไฟ'));
    expect(props.onDeleteCategory).toHaveBeenCalledWith('power');
    click(btn('ลบกลุ่ม: ว่าง'));
    click(btn('กดอีกครั้งเพื่อยืนยันลบ: ว่าง'));
    expect(props.onDeleteGroup).toHaveBeenCalledWith('g-empty');
  });

  it('a new category goes into the group whose button was pressed', () => {
    show();
    click(btn('เพิ่มหมวดหมู่ใน ค่าหอ/ที่พัก'));
    expect(props.onAddCategory).toHaveBeenCalledWith('expense', 'g-home');
  });

  it('↑ ↓ on a grip re-orders inside its own list only', () => {
    show();
    key(grip('rice'), 'ArrowUp'); // already first
    expect(props.onReorderCategories).not.toHaveBeenCalled();
    key(grip('rice'), 'ArrowDown');
    expect(props.onReorderCategories).toHaveBeenCalledWith(['tea', 'rice']);
    key(grip('g-home'), 'ArrowUp');
    expect(props.onReorderGroups).toHaveBeenCalledWith(['g-home', 'g-food', 'g-empty']);
  });

  it('dropping a row on another moves it there; a row of another group does nothing', () => {
    show();
    const fire = (el: Element, kind: string, clientY = 0) => act(() => {
      const e = new MouseEvent(kind, { bubbles: true, cancelable: true, clientY });
      Object.defineProperty(e, 'dataTransfer', { value: { setData() {}, setDragImage() {} } });
      el.dispatchEvent(e);
    });
    const row = (id: string) => q(`[data-flip-id="${id}"]`)!;
    fire(grip('rice'), 'dragstart');
    fire(row('power'), 'dragover', 5); fire(row('power'), 'drop', 5);
    expect(props.onReorderCategories).not.toHaveBeenCalled();
    fire(row('tea'), 'dragover', 5); fire(row('tea'), 'drop', 5); // below the middle (jsdom boxes are 0 high): after it
    expect(props.onReorderCategories).toHaveBeenCalledWith(['tea', 'rice']);
  });

  it('renaming a category the overview looks for by name asks first', async () => {
    show();
    const input = btn('เลือกไอคอนของ ค่าไฟ').closest('.group\\/cat')!.querySelector('input')!;
    act(() => input.focus());
    type(input, 'ไฟฟ้า');
    await act(async () => { input.blur(); });
    expect(props.onChangeCategory).not.toHaveBeenCalled();
    expect(container!.textContent).toContain('ใช้ชื่อใหม่');
  });

  it('a category whose group is gone is shown first, with a group to pick', () => {
    show({ categories: [...CATS, cat('lost', { name: 'หลง', cashflowGroup: 'ghost' })] });
    expect(names()[0]).toBe('หลง');
    click(btn('ย้าย หลง ไปกลุ่มอื่น'));
    click([...document.querySelectorAll('[role="option"]')].find(o => o.textContent === 'ค่ากิน'));
    expect(props.onChangeCategory).toHaveBeenCalledWith('lost', 'cashflowGroup', 'g-food');
  });
});
