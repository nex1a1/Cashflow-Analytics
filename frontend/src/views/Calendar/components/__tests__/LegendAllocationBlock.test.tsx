// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import LegendAllocationBlock, { LegendAllocationBlockProps, mergeByCategory } from '../LegendAllocationBlock';
import type { AllocationTotals, LegendGroupItem } from '../../utils/calendarLegend';
import { click } from '@/test-utils/dom';

let root: Root | null = null;
let container: HTMLElement | null = null;

const group = (id: string, type: string, cats: { id: string; name: string; color?: string | null }[], total: number): LegendGroupItem => ({
  groupObj: { id, name: `กลุ่ม-${id}`, type, icon: 'wallet', color: '#336699' },
  categories: cats,
  groupTotal: total,
});

const ALLOC: AllocationTotals = {
  need: 3000, want: 1000, savings: 6000, totalExpense: 10000,
  needPct: 30, wantPct: 10, savingsPct: 60,
  needCats: [{ id: 'rent', name: 'ค่าเช่า', groupName: 'บ้าน', amount: 3000, color: '#111111' }],
  wantCats: [{ id: 'fun', name: 'หนัง', groupName: 'บันเทิง', amount: 1000, color: '#222222' }],
  savingsCats: [
    { name: 'เงินเก็บ', groupName: 'กระแสเงินสด', amount: 5500, color: '#00AA00' },
    { id: 'gold', name: 'ทอง', groupName: 'ลงทุน', amount: 500, color: '#AAAA00' },
  ],
};

const GROUPS: LegendGroupItem[] = [
  group('inc', 'income', [{ id: 'sal', name: 'เงินเดือน', color: '#10B981' }, { id: 'bonus', name: 'โบนัส' }], 10000),
  group('exp', 'expense', [{ id: 'rent', name: 'ค่าเช่า' }, { id: 'fun', name: 'หนัง' }], 4000),
];
const AMOUNTS = { sal: 9000, bonus: 1000, rent: 3000, fun: 1000, gold: 500 };

const props = (over: Partial<LegendAllocationBlockProps> = {}): LegendAllocationBlockProps => ({
  sortedGroups: GROUPS,
  catAmounts: AMOUNTS,
  excludedCategoryIds: new Set(),
  toggleCategory: vi.fn(),
  setCategoriesHidden: vi.fn(),
  legendSortMode: 'structure',
  handleSetSortMode: vi.fn(),
  allocationTotals: ALLOC,
  ...over,
});

const mount = (p: LegendAllocationBlockProps) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<LegendAllocationBlock {...p} />));
  return p;
};
const head = (label: string) => [...container!.querySelectorAll<HTMLButtonElement>('[data-section-head]')]
  .find(b => b.firstElementChild!.textContent?.trim() === label)!;
const row = (name: string) => [...container!.querySelectorAll<HTMLButtonElement>('button[data-cat-row]')]
  .find(b => b.querySelector('[data-cat-name]')?.textContent === name)!;

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
});

describe('LegendAllocationBlock — one list', () => {

  it('a hidden income category stays listed (dimmed) but leaves the income total', () => {
    mount(props({ excludedCategoryIds: new Set(['bonus:income']) }));
    expect(head('รายรับ').lastElementChild!.textContent).toBe('฿9,000.00');
    expect(row('โบนัส').getAttribute('aria-pressed')).toBe('false');
    expect(row('โบนัส').className).toContain('opacity-35');
  });

});

describe('LegendAllocationBlock — hiding from the calendar', () => {

  it('a section header hides its categories while any is shown, and shows them all once none is', () => {
    const p = mount(props());
    click(head('SAVE'));
    expect(p.setCategoriesHidden).toHaveBeenLastCalledWith(['gold'], true);
    act(() => root!.render(<LegendAllocationBlock {...props({ setCategoriesHidden: p.setCategoriesHidden, allocationTotals: { ...ALLOC, savingsCats: [{ ...ALLOC.savingsCats[1], excluded: true }] } })} />));
    click(head('SAVE'));
    expect(p.setCategoriesHidden).toHaveBeenLastCalledWith(['gold'], false);
  });

});

describe('mergeByCategory (รวมรายจ่าย)', () => {
  it('adds a category split over NEED and WANT into one row that hides both parts', () => {
    const rows = mergeByCategory([
      { id: 'food:need', catId: 'food', name: 'อาหาร', groupName: 'g', amount: 43600, color: '#111111' },
      { id: 'rent:need', catId: 'rent', name: 'ค่าเช่า', groupName: 'g', amount: 450000, color: '#111111', excluded: true },
      { id: 'food:want', catId: 'food', name: 'อาหาร', groupName: 'g', amount: 66800, color: '#111111', excluded: true },
    ]);
    expect(rows.map(r => r.name)).toEqual(['อาหาร', 'ค่าเช่า']);
    expect(rows[0]).toMatchObject({ amount: 110400, ids: ['food:need', 'food:want'], excluded: false });
    expect(rows[1]).toMatchObject({ amount: 450000, excluded: true });
  });
});
