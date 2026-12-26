// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import CategoryMatrixFilter from '../common/CategoryMatrixFilter';
import { click, q } from '@/test-utils/dom';
import type { Category, CashflowGroup } from '@/types';

const groups: CashflowGroup[] = [
  { id: 'g-sal', name: 'เงินเดือน', type: 'income', order_index: 1 },
  { id: 'g-food', name: 'ค่ากิน', type: 'expense', order_index: 2 },
  { id: 'g-fun', name: 'บันเทิง', type: 'expense', order_index: 3 },
  { id: 'g-sav', name: 'ลงทุน/ออม', type: 'savings', order_index: 4 },
] as CashflowGroup[];
const cats: Category[] = [
  { id: 'c-salary', name: 'เงินเดือนประจำ', type: 'income', cashflow_group_id: 'g-sal', color: '#10B981', order_index: 1 },
  { id: 'c-bonus', name: 'โบนัส', type: 'income', cashflow_group_id: 'g-sal', order_index: 2 },
  { id: 'c-lunch', name: 'มื้อกลางวัน', type: 'expense', cashflow_group_id: 'g-food', color: '#F97316', order_index: 2 },
  { id: 'c-coffee', name: 'กาแฟ', type: 'expense', cashflow_group_id: 'g-food', color: '#A855F7', order_index: 1, icon: 'wallet' },
  { id: 'c-movie', name: 'หนัง', type: 'expense', cashflowGroup: 'g-fun', order_index: 1 } as Category, // linked by the camel-case field
  { id: 'c-gold', name: 'ออมทอง', type: 'savings', cashflow_group_id: 'g-sav', order_index: 1 },
  { id: 'c-loose', name: 'ไม่มีกลุ่ม', type: 'expense', order_index: 1 },
];

let sel: 'ALL' | string[];
interface HarnessProps {
  initial?: 'ALL' | string[]; active?: Set<string> | null; typeFilter?: string; categories?: Category[]; cashflowGroups?: CashflowGroup[];
}
function Harness({ initial = 'ALL', active = null, typeFilter = 'ALL', categories = cats, cashflowGroups = groups }: HarnessProps) {
  const [value, setValue] = useState<'ALL' | string[]>(initial);
  sel = value;
  return <CategoryMatrixFilter categories={categories} cashflowGroups={cashflowGroups} selectedCategories={value} onChange={setValue} activeCategoryNames={active} typeFilter={typeFilter} />;
}

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = (props: HarnessProps = {}, open = true) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<Harness {...props} />));
  if (open) click(trigger());
};
const trigger = () => q<HTMLButtonElement>('button[title="หมวดหมู่"]')!;
const chip = (name: string) => [...document.querySelectorAll<HTMLButtonElement>('[data-category-panel] button')].find(b => b.textContent === name)!;
const groupChip = (name: string) => q<HTMLButtonElement>(`button[title="คลิกเพื่อสลับเลือกหมวดหมู่ทั้งหมดในกลุ่ม ${name}"]`)!;
const names = (v: 'ALL' | string[]) => (v === 'ALL' ? v : [...v].sort());

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
});

describe('CategoryMatrixFilter — choosing', () => {
  it('the first click shows only that category, the next one adds to it', () => {
    mount();
    click(chip('กาแฟ'));
    expect(names(sel)).toEqual(['กาแฟ']);
    click(chip('หนัง'));
    expect(names(sel)).toEqual(names(['กาแฟ', 'หนัง']));
  });

  it('taking the last one off goes back to everything, never to an empty list', () => {
    mount({ initial: ['กาแฟ'] });
    click(chip('กาแฟ'));
    expect(sel).toBe('ALL');
  });

  it('a group name picks its whole row, and a second click takes it off', () => {
    mount({ initial: ['หนัง', 'กาแฟ'] });
    expect(groupChip('ค่ากิน').textContent).toContain('1/2');
    click(groupChip('ค่ากิน'));
    expect(names(sel)).toEqual(names(['หนัง', 'กาแฟ', 'มื้อกลางวัน']));
    click(groupChip('ค่ากิน'));
    expect(names(sel)).toEqual(['หนัง']);
  });

  it('with the type filter on income, only income categories are offered', () => {
    mount({ typeFilter: 'INCOME' });
    expect(groupChip('ค่ากิน')).toBeNull();
    click(groupChip('เงินเดือน'));
    expect(names(sel)).toEqual(names(['เงินเดือนประจำ', 'โบนัส']));
  });
});
