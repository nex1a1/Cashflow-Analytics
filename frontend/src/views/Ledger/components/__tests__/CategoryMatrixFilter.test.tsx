// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import CategoryMatrixFilter from '../common/CategoryMatrixFilter';
import { byText, click, q } from '@/test-utils/dom';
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
const trigger = () => q<HTMLButtonElement>('button[title="คลิกเพื่อเลือกกลุ่มและหมวดหมู่ย่อย"]')!;
const popover = () => q('div.z-999');
const groupChip = (name: string) => q<HTMLButtonElement>(`button[title="คลิกเพื่อสลับเลือกหมวดหมู่ทั้งหมดในกลุ่ม ${name}"]`)!;
const names = (v: 'ALL' | string[]) => (v === 'ALL' ? v : [...v].sort());

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
});

describe('CategoryMatrixFilter — the two tiers', () => {
  it('groups with how many of their categories are ticked, income apart from the rest', () => {
    mount({ initial: ['กาแฟ', 'หนัง'] });
    expect(groupChip('ค่ากิน').textContent).toContain('1/2');
    expect(groupChip('บันเทิง').textContent).toContain('1/1');
    expect(groupChip('เงินเดือน').textContent).toContain('0/2');
    expect(popover()!.textContent).toContain('ชั้นที่ 1');
    expect(popover()!.textContent).toContain('ชั้นที่ 2');
  });

});

describe('CategoryMatrixFilter — choosing', () => {

  it('with the type filter on income, choices only involve income categories', () => {
    mount({ typeFilter: 'INCOME' });
    click(byText('button', '[เลือกทั้งหมด]'));
    expect(names(sel)).toEqual(names(['เงินเดือนประจำ', 'โบนัส']));
  });

});
