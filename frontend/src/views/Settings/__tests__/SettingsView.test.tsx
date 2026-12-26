// @vitest-environment jsdom
import type { Mock } from 'vitest';
type AnyMock = Mock<(...args: any[]) => any>;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import SettingsView, { SettingsViewProps } from '../index';
import { flush } from '@/test-utils/dom';
import { dayType, grp } from './fixtures';
import type { CashflowGroup } from '@/types';

const h = vi.hoisted(() => ({ tree: null as null | Record<string, any> }));
vi.mock('../components/TypeSection', () => ({ default: (p: Record<string, any>) => { if (p.type === 'expense') h.tree = p; return null; } }));
const usage = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('@/services/api', async (orig) => ({ ...(await orig<object>()), usageService: usage }));

const FOOD = grp('g-food', { name: 'ค่ากิน', type: 'expense', order_index: 2 });
const BILLS = grp('g-bills', { name: 'ค่าบิล', type: 'expense', order_index: 1 });
const PAY = grp('g-pay', { name: 'เงินเดือน', type: 'income', allocation_type: null, order_index: 3 });
const SAVE = grp('g-save', { name: 'ลงทุน', type: 'savings', allocation_type: 'savings', order_index: 4 });
const PAY2 = grp('g-pay2', { name: 'โบนัส', type: 'income', allocation_type: null, order_index: 0 });
const SAVE2 = grp('g-save2', { name: 'ออม', type: 'savings', allocation_type: 'savings', order_index: 0 });
const GROUPS = [FOOD, BILLS, PAY, SAVE, PAY2, SAVE2];

let root: Root | null = null;
let container: HTMLElement | null = null;
let props: SettingsViewProps;
const fn = () => vi.fn();
const baseProps = (over: Partial<SettingsViewProps> = {}): SettingsViewProps => ({
  categories: [], cashflowGroups: GROUPS, setCashflowGroups: fn() as never,
  handleAddCategory: fn() as never, handleCategoryChange: fn(), handleDeleteCategory: fn(), handleReorderCategories: fn(),
  handleAddCashflowGroup: fn(), handleUpdateCashflowGroup: vi.fn(async () => undefined), handleDeleteCashflowGroup: fn(), handleReorderCashflowGroups: fn(),
  dayTypeConfig: [dayType('work'), dayType('off')], handleDayTypeConfigChange: fn(), handleAddDayType: fn(), handleDeleteDayType: fn(), handleReorderDayTypes: fn(),
  handleDeleteAllData: fn(), transactions: [], ...over,
});
const render = () => act(() => root!.render(<SettingsView {...props} />));
const mount = (over: Partial<SettingsViewProps> = {}) => {
  props = baseProps(over);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  render();
};
const call = (fnRef: unknown) => (fnRef as AnyMock);

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  h.tree = null;
  usage.get.mockReset().mockResolvedValue({ categories: { c1: 5 }, dayTypes: {} });
});
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('SettingsView usage counts', () => {
  it('usage counts come from the server, not from the rows that happen to be loaded', async () => {
    mount();
    expect(h.tree!.counts).toBeNull();
    await flush();
    expect(h.tree!.counts).toEqual({ c1: 5 });
  });
});

describe('SettingsView following new data', () => {

  it('saving a group change uses the groups as they are now', async () => {
    mount();
    const renamed = { ...FOOD, name: 'อาหารใหม่' };
    act(() => root!.render(<SettingsView {...props} cashflowGroups={[renamed, BILLS, PAY, SAVE]} />));
    await act(async () => { await h.tree!.onChangeGroup('g-food', 'color', '#ABCDEF'); });
    expect(props.handleUpdateCashflowGroup).toHaveBeenCalledWith({ ...renamed, color: '#ABCDEF' }, { silent: true });
  });
});

describe('SettingsView changing a group', () => {
  const change = (id: string, field: string, value: unknown) => h.tree!.onChangeGroup(id, field, value) as Promise<boolean>;

  it('shows the change at once, then saves it quietly, and reports success', async () => {
    mount();
    let ok: boolean | undefined;
    await act(async () => { ok = await change('g-food', 'name', 'อาหาร'); });
    expect(ok).toBe(true);
    const updater = call(props.setCashflowGroups).mock.calls[0][0] as (prev: CashflowGroup[]) => CashflowGroup[];
    const next = updater(GROUPS);
    expect(next.find(g => g.id === 'g-food')!.name).toBe('อาหาร');
    expect(next.filter(g => g.id !== 'g-food')).toEqual(GROUPS.filter(g => g.id !== 'g-food')); // nothing else touched
    expect(props.handleUpdateCashflowGroup).toHaveBeenCalledWith({ ...FOOD, name: 'อาหาร' }, { silent: true });
  });

  it('a refused save puts the old value back and reports failure', async () => {
    mount({ handleUpdateCashflowGroup: vi.fn(async () => { throw new Error('400'); }) });
    let ok: boolean | undefined;
    await act(async () => { ok = await change('g-food', 'name', 'อาหาร'); });
    expect(ok).toBe(false);
    const calls = call(props.setCashflowGroups).mock.calls;
    expect(calls).toHaveLength(2);
    const optimistic = (calls[0][0] as (p: CashflowGroup[]) => CashflowGroup[])(GROUPS);
    const rollback = calls[1][0] as (p: CashflowGroup[]) => CashflowGroup[];
    expect(rollback(optimistic)).toEqual(GROUPS);
  });

  // แก้กลุ่มหนึ่ง (บันทึกไม่ผ่าน) ระหว่างนั้นแก้อีกช่อง/อีกกลุ่มไปแล้ว: ย้อนแค่ค่าที่บันทึกไม่ผ่าน ไม่ย้อนทั้งรายการ
  it('a refused save does not undo newer edits of other fields or groups', async () => {
    mount({ handleUpdateCashflowGroup: vi.fn(async () => { throw new Error('400'); }) });
    await act(async () => { await change('g-food', 'name', 'อาหาร'); });
    const rollback = call(props.setCashflowGroups).mock.calls[1][0] as (p: CashflowGroup[]) => CashflowGroup[];
    const meanwhile = GROUPS.map(g =>
      g.id === 'g-food' ? { ...g, name: 'อาหาร', color: '#000000' } : g.id === 'g-bills' ? { ...g, name: 'บิลใหม่' } : g);
    const after = rollback(meanwhile);
    expect(after.find(g => g.id === 'g-food')).toEqual({ ...FOOD, color: '#000000' });
    expect(after.find(g => g.id === 'g-bills')!.name).toBe('บิลใหม่');
  });

  it('a refused save does not undo a newer value of the same field', async () => {
    mount({ handleUpdateCashflowGroup: vi.fn(async () => { throw new Error('400'); }) });
    await act(async () => { await change('g-food', 'name', 'ร่าง'); });
    const rollback = call(props.setCashflowGroups).mock.calls[1][0] as (p: CashflowGroup[]) => CashflowGroup[];
    const meanwhile = GROUPS.map(g => (g.id === 'g-food' ? { ...g, name: 'สุดท้าย' } : g));
    expect(rollback(meanwhile).find(g => g.id === 'g-food')!.name).toBe('สุดท้าย');
  });

  it('a group that is not in the list is shown as changed but nothing is saved', async () => {
    mount();
    let ok: boolean | undefined;
    await act(async () => { ok = await change('ghost', 'name', 'x'); });
    expect(ok).toBe(true);
    expect(props.handleUpdateCashflowGroup).not.toHaveBeenCalled();
  });
});
