// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import DayDetailModal, { DayDetailModalProps } from '../index';
import { flush, flushAll, click, key, type, q, byText } from '@/test-utils/dom';
import type { CashflowGroup, Category, DayType, TransactionDisplay } from '@/types';

// The real modal tree is rendered (form, list, note field, suggestions, delete button). Only the two contexts it
// reads and the API layer are replaced, so nothing here depends on a provider stack or a network.
const h = vi.hoisted(() => ({ portfolio: null as unknown }));
vi.mock('@/context/PortfolioContext', () => ({ usePortfolio: () => ({ portfolio: h.portfolio }) }));
vi.mock('@/context/AppFilterContext', () => ({ useAppFilter: () => ({ filterPeriod: '2026-10' }) }));
vi.mock('@/services/api', () => ({
  transactionService: { getAll: () => Promise.resolve([]) },
  settingsService: { getAll: () => Promise.resolve({}), save: () => Promise.resolve() },
}));

const DAY = '2026-10-07'; // a Wednesday

const groups: CashflowGroup[] = [
  { id: 'g-inc', name: 'รายรับ', type: 'income', allocation_type: null, order_index: 1 },
  { id: 'g-exp', name: 'รายจ่ายประจำวัน', type: 'expense', allocation_type: 'need', order_index: 2 },
  { id: 'g-sav', name: 'ลงทุน', type: 'savings', allocation_type: 'savings', order_index: 3 },
];
const categories: Category[] = [
  { id: 'c-food', name: 'ค่ากิน', type: 'expense', order_index: 1, cashflow_group_id: 'g-exp', allocation_type: 'need' },
  { id: 'c-fun', name: 'บันเทิง', type: 'expense', order_index: 2, cashflow_group_id: 'g-exp', allocation_type: 'want' },
  { id: 'c-salary', name: 'เงินเดือน', type: 'income', order_index: 3, cashflow_group_id: 'g-inc' },
  { id: 'c-save', name: 'ออมทอง', type: 'savings', order_index: 4, cashflow_group_id: 'g-sav', allocation_type: 'savings' },
];
const dayTypeConfig: DayType[] = [
  { id: 'dt-work', name: 'workday', label: 'วันทำงาน', color: '#10B981' },
  { id: 'dt-hol', name: 'holiday', label: 'วันหยุด', color: '#DA291C' },
];
const asset = {
  id: 'a1', name: 'กองทุนทดสอบ', kind: 'fund', symbol: null, unitLabel: 'หน่วย', autoPrice: false, units: 0.3, cost: 300,
  avgCostPerUnit: 1000, price: null, priceAt: null, priceSource: null, marketValue: null, unrealized: null, unrealizedPct: null,
  realized: 0, oversold: false, trades: [],
};

const tx = (id: string, category: string, category_id: string, amount: number, description: string, extra: Partial<TransactionDisplay> = {}): TransactionDisplay =>
  ({ id, date: DAY, category, category_id, description, amount, ...extra });
const dayRows: TransactionDisplay[] = [
  tx('t1', 'ค่ากิน', 'c-food', 120, 'ข้าวมันไก่', { allocation_type: 'need' }),
  tx('t2', 'ค่ากิน', 'c-food', 65, 'กาแฟ', { allocation_type: 'need' }),
  tx('t3', 'บันเทิง', 'c-fun', 300, 'ดูหนัง', { allocation_type: 'want' }),
  tx('t4', 'เงินเดือน', 'c-salary', 1000, 'โบนัส'),
  tx('t5', 'ออมทอง', 'c-save', 500, 'ซื้อ', { asset_id: 'a1', units: 0.5, allocation_type: 'savings' }),
  tx('t6', 'ออมทอง', 'c-save', -200, 'ขาย', { asset_id: 'a1', units: 0.2, allocation_type: 'savings' }),
  { ...tx('t7', 'ค่ากิน', 'c-food', 999, 'พรุ่งนี้'), date: '2026-10-08' }, // another day: must not show on DAY
];

let root: Root | null = null;
let container: HTMLElement | null = null;

async function mount(props: Partial<DayDetailModalProps> = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const full = (p: Partial<DayDetailModalProps>): DayDetailModalProps => ({
    dateStr: DAY,
    transactions: dayRows,
    categories,
    cashflowGroups: groups,
    dayTypeConfig,
    onClose: vi.fn(),
    onSave: vi.fn().mockResolvedValue(undefined),
    onDelete: vi.fn(),
    ...p,
  });
  const render = (p: Partial<DayDetailModalProps>) => act(() => root!.render(<DayDetailModal {...full(p)} />));
  render(props);
  await flush();
  return { rerender: async (p: Partial<DayDetailModalProps>) => { render({ ...props, ...p }); await flush(); } };
}

const rowBtn = (title: string) => q<HTMLButtonElement>(`button[aria-label^="แก้ไขรายการ: ${title}"]`);
const rowTitles = () => [...document.querySelectorAll('button[aria-label^="แก้ไขรายการ:"] > span.flex-1')].map(p => p.textContent);
const headings = () => [...document.querySelectorAll('p')].map(p => p.textContent?.trim() ?? '');
const chip = (label: string) => {
  const el = [...document.querySelectorAll('span')].find(s => s.firstElementChild?.tagName === 'SPAN' && s.firstElementChild.textContent === label);
  return el ? el.textContent!.replace(label, '').trim() : undefined;
};
const amountInput = () => q<HTMLInputElement>('input[aria-label="จำนวนเงิน"]')!;
const descInput = () => q<HTMLInputElement>('input[placeholder="รายละเอียด..."]')!;
const saveBtn = () => [...document.querySelectorAll<HTMLButtonElement>('button[type="submit"]')][0];
const formTab = (label: string) => [...document.querySelectorAll<HTMLElement>('form button')].find(b => b.textContent?.trim() === label)!;
const noteInput = () => q<HTMLInputElement>('input[aria-label="โน้ตประจำวัน"]');

beforeAll(() => {
  // not implemented by jsdom
  Element.prototype.scrollIntoView = vi.fn();
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as any;
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as any;
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
  h.portfolio = null;
  vi.restoreAllMocks();
});

describe('DayDetailModal — header and summary', () => {

  it('adds up only that day: income, expense, net savings (a sell subtracts) and what is left', async () => {
    await mount();
    expect(chip('รับ')).toBe('+฿1,000.00');
    expect(chip('จ่าย')).toBe('−฿485.00'); // 120 + 65 + 300, not the 999 from tomorrow
    expect(chip('ลงทุน/ออม')).toBe('฿300.00'); // 500 buy − 200 sell
    expect(chip('คงเหลือ')).toBe('+฿515.00'); // 1000 − 485: money invested is still money left
  });

  it('flags a negative net in the danger colour and prefixes it with a minus', async () => {
    await mount({ transactions: [tx('x1', 'ค่ากิน', 'c-food', 50, 'ข้าว'), tx('x2', 'เงินเดือน', 'c-salary', 20, 'คืนเงิน')] });
    expect(chip('คงเหลือ')).toBe('−฿30.00');
    const net = [...document.querySelectorAll('span')].find(s => s.firstElementChild?.textContent === 'คงเหลือ')!;
    expect(net.className).toContain('text-danger');
  });

  it('a row whose category is gone still shows and counts as an expense, as in the Calendar', async () => {
    await mount({ transactions: [tx('x1', 'หมวดที่ลบไปแล้ว', 'c-gone', 70, 'ของเก่า')] });
    expect(rowTitles()).toEqual(['ของเก่า']);
    expect(chip('จ่าย')).toBe('−฿70.00');
  });

  it('lists only that day, grouped and counted, with the asset and units on trade rows', async () => {
    h.portfolio = { assets: [asset] };
    await mount();
    expect(headings()).toEqual(expect.arrayContaining(['รายรับ (1)', 'รายจ่าย (3)', 'ลงทุน/ออม (2)']));
    expect(rowTitles()).not.toContain('พรุ่งนี้');
    const badges = [...document.querySelectorAll('span')].map(s => s.textContent);
    expect(badges).toContain('ซื้อ · กองทุนทดสอบ · 0.5');
    expect(badges).toContain('ขาย · กองทุนทดสอบ · 0.2');
  });

});

describe('DayDetailModal — adding an item', () => {
  it('saves an expense with the form\'s category, allocation and a baht amount, then clears the form', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], onSave });
    type(amountInput(), '85.5');
    type(descInput(), 'ชานม');
    click(saveBtn());
    await flushAll();

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({
      date: DAY, category: 'ค่ากิน', category_id: 'c-food', description: 'ชานม', amount: 85.5,
      allocation_type: 'need', asset_id: null, units: null,
    });
    expect(typeof onSave.mock.calls[0][0].id).toBe('string');
    expect(amountInput().value).toBe('');
    expect(descInput().value).toBe('');
  });

  it('an expense is NEED or WANT only (SAVE means investing, which has its own form tab); a click overrides the category default', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], onSave });
    const alloc = [...document.querySelectorAll<HTMLButtonElement>('form button')].filter(b => ['NEED', 'WANT', 'SAVE'].includes(b.textContent!.trim()));
    expect(alloc.map(b => b.textContent!.trim())).toEqual(['NEED', 'WANT']);
    click(alloc[1]);
    type(amountInput(), '20');
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ category_id: 'c-food', allocation_type: 'want' });
  });

  it('uses the category name when the description is left empty', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], onSave });
    type(amountInput(), '10');
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0].description).toBe('ค่ากิน');
  });

  it('shows an inline error and saves nothing for an empty or zero amount', async () => {
    const onSave = vi.fn();
    await mount({ transactions: [], onSave });
    click(saveBtn());
    await flushAll();
    expect(document.body.textContent).toContain('ระบุจำนวนเงิน');
    expect(amountInput().getAttribute('aria-invalid')).toBe('true');

    type(amountInput(), '0');
    click(saveBtn());
    await flushAll();
    expect(document.body.textContent).toContain('ต้องมากกว่า 0');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('keeps what was typed and says so inline when the save fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onSave = vi.fn().mockRejectedValue(new Error('network'));
    await mount({ transactions: [], onSave });
    type(amountInput(), '85.5');
    type(descInput(), 'ชานม');
    click(saveBtn());
    await flushAll();

    expect(document.body.textContent).toContain('บันทึกไม่สำเร็จ ข้อมูลที่กรอกยังอยู่');
    expect(amountInput().value).toBe('85.5');
    expect(descInput().value).toBe('ชานม');
    expect(rowTitles()).not.toContain('ชานม'); // the optimistic row is rolled back
  });

  it('saves a plain savings row as a positive amount without an asset', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], onSave });
    click(formTab('ลงทุน/ออม'));
    type(amountInput(), '500');
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ category_id: 'c-save', amount: 500, asset_id: null, units: null, allocation_type: 'savings' });
  });

  it('saves a sell as a negative amount tied to the chosen asset and units', async () => {
    h.portfolio = { assets: [asset] };
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], onSave });
    click(formTab('ลงทุน/ออม'));

    click(q('button[aria-label="สินทรัพย์"]'));
    click(byText('[role="option"]', 'กองทุนทดสอบ'));
    click(byText('[role="group"][aria-label="ซื้อหรือขาย"] button', 'ขาย'));
    type(q('#daily-units'), '0.2');
    type(amountInput(), '200');
    click(saveBtn());
    await flushAll();

    expect(onSave.mock.calls[0][0]).toMatchObject({ category_id: 'c-save', amount: -200, asset_id: 'a1', units: 0.2, allocation_type: 'savings' });
  });

  it('refuses an asset trade without units and says why', async () => {
    h.portfolio = { assets: [asset] };
    const onSave = vi.fn();
    await mount({ transactions: [], onSave });
    click(formTab('ลงทุน/ออม'));
    click(q('button[aria-label="สินทรัพย์"]'));
    click(byText('[role="option"]', 'กองทุนทดสอบ'));
    type(amountInput(), '200');
    click(saveBtn());
    await flushAll();

    expect(document.body.textContent).toContain('ระบุจำนวนหน่วยที่มากกว่า 0');
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe('DayDetailModal — editing a row', () => {
  it('saves under the same id and date with only what was changed, then goes back to adding', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ onSave });
    click(rowBtn('ดูหนัง'));
    expect(amountInput().value).toBe('300');
    type(amountInput(), '280');
    click(saveBtn());
    await flushAll();
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0][0]).toMatchObject({ id: 't3', date: DAY, category_id: 'c-fun', description: 'ดูหนัง', amount: 280, allocation_type: 'want', asset_id: null });
    expect(amountInput().value).toBe('');
  });

  it('keeps the NEED/WANT saved on the row over its category default', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ onSave, transactions: [tx('x1', 'ค่ากิน', 'c-food', 900, 'บุฟเฟต์', { allocation_type: 'want' })] });
    click(rowBtn('บุฟเฟต์'));
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ id: 'x1', allocation_type: 'want' });
  });

  it('a sell stays a sell: negative amount, asset and units', async () => {
    h.portfolio = { assets: [asset] };
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ onSave });
    click(rowBtn('ขาย'));
    type(amountInput(), '250');
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ id: 't6', amount: -250, asset_id: 'a1', units: 0.2, category_id: 'c-save' });
  });

  it('a failed save keeps the edit open; cancelling brings back what was being typed before', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onSave = vi.fn().mockRejectedValue(new Error('network'));
    await mount({ onSave });
    type(descInput(), 'ชานม');
    click(rowBtn('ดูหนัง'));
    type(amountInput(), '280');
    click(saveBtn());
    await flushAll();
    expect(amountInput().value).toBe('280');
    click(byText('form button', 'ยกเลิก'));
    expect(descInput().value).toBe('ชานม');
  });
});

describe('DayDetailModal — unsaved input', () => {
  it('follows to the next day and is saved there', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ onSave });
    type(descInput(), 'ชานม');
    type(amountInput(), '45');
    click(q('button[title^="วันถัดไป"]'));
    expect(descInput().value).toBe('ชานม');
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ date: '2026-10-08', description: 'ชานม', amount: 45 });
  });

  it('Esc warns first and closes on the second press; with nothing typed it closes at once', async () => {
    const onClose = vi.fn();
    await mount({ onClose });
    type(descInput(), 'ชานม');
    key(descInput(), 'Escape');
    expect(onClose).not.toHaveBeenCalled();
    expect(q('[role="alert"]')!.textContent).toContain('พิมพ์ค้าง');
    key(descInput(), 'Escape');
    expect(onClose).toHaveBeenCalledTimes(1);

    type(descInput(), '');
    key(descInput(), 'Escape');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('a changed edit is not dropped by stepping to another day without a warning', async () => {
    await mount();
    click(rowBtn('ดูหนัง'));
    type(amountInput(), '280');
    click(q('button[title^="วันถัดไป"]'));
    expect(amountInput().value).toBe('280');
    click(q('button[title^="วันถัดไป"]'));
    expect(amountInput().value).toBe('');
    expect(rowTitles()).toEqual(['พรุ่งนี้']);
  });
});

describe('DayDetailModal — quick suggestions', () => {

  it('a suggestion in the category already picked keeps its allocation, and the next category change still takes that category\'s default', async () => {
    const cats = [...categories, { id: 'c-rent', name: 'ค่าเช่า', type: 'expense', order_index: 5, cashflow_group_id: 'g-exp', allocation_type: 'need' } as Category];
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], categories: cats, onSave, frequentItems: [
      { categoryId: 'c-food', categoryName: 'ค่ากิน', description: 'บุฟเฟต์', amount: 900, allocation_type: 'want', count: 3, lastDate: '2026-10-01' },
    ] });
    click(document.querySelector('.sugg-item')); // same category as the form's default (ค่ากิน), but WANT
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    // pick ค่าเช่า (NEED) by hand
    click([...document.querySelectorAll<HTMLButtonElement>('form button')].find(b => b.textContent?.includes('ค่ากิน'))!);
    click([...document.querySelectorAll<HTMLButtonElement>('.tactical-scrollbar button')].find(b => b.querySelector('span.font-semibold')?.textContent === 'ค่าเช่า')!);
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ category_id: 'c-rent', allocation_type: 'need' });
  });

  it('a suggestion in another category keeps its own allocation instead of that category\'s default', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], onSave, frequentItems: [
      { categoryId: 'c-fun', categoryName: 'บันเทิง', description: 'ค่าเน็ตบ้าน', amount: 599, allocation_type: 'need', count: 4, lastDate: '2026-10-01' },
    ] });
    click(document.querySelector('.sugg-item')); // บันเทิง defaults to WANT, the suggestion says NEED
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ category_id: 'c-fun', allocation_type: 'need', amount: 599 });
  });

  it('after a suggestion, the next category picked by hand takes its own default again', async () => {
    const cats = [...categories, { id: 'c-shop', name: 'ช้อปปิ้ง', type: 'expense', order_index: 6, cashflow_group_id: 'g-exp', allocation_type: 'want' } as Category];
    const onSave = vi.fn().mockResolvedValue(undefined);
    await mount({ transactions: [], categories: cats, onSave, frequentItems: [
      { categoryId: 'c-fun', categoryName: 'บันเทิง', description: 'ค่าเน็ตบ้าน', amount: 599, allocation_type: 'need', count: 4, lastDate: '2026-10-01' },
    ] });
    click(document.querySelector('.sugg-item')); // บันเทิง, but NEED
    await act(async () => { await new Promise(r => setTimeout(r, 30)); });
    click([...document.querySelectorAll<HTMLButtonElement>('form button')].find(b => b.textContent?.includes('บันเทิง'))!);
    click([...document.querySelectorAll<HTMLButtonElement>('.tactical-scrollbar button')].find(b => b.querySelector('span.font-semibold')?.textContent === 'ช้อปปิ้ง')!);
    click(saveBtn());
    await flushAll();
    expect(onSave.mock.calls[0][0]).toMatchObject({ category_id: 'c-shop', allocation_type: 'want' });
  });

});

describe('DayDetailModal — deleting a row', () => {
  const deleteBtn = (title: string) => q(`button[aria-label^="ลบรายการ: ${title}"]`) ?? q(`button[aria-label^="กดอีกครั้งเพื่อยืนยันลบ: ${title}"]`);

  it('needs two clicks: the first only arms the button', async () => {
    const onDelete = vi.fn();
    await mount({ onDelete });
    click(deleteBtn('ข้าวมันไก่'));
    expect(onDelete).not.toHaveBeenCalled();
    expect(deleteBtn('ข้าวมันไก่')!.getAttribute('aria-label')).toContain('กดอีกครั้งเพื่อยืนยันลบ');

    click(deleteBtn('ข้าวมันไก่'));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onDelete).toHaveBeenCalledWith('t1');
  });

  it('fades the row out first, deletes after the fade, and brings the row back if it is still there (delete failed)', async () => {
    let finish!: () => void;
    const fade = { finished: new Promise<void>(r => { finish = r; }), cancel: vi.fn() };
    const animate = vi.fn(() => fade);
    (HTMLElement.prototype as any).animate = animate;
    try {
      const onDelete = vi.fn().mockResolvedValue(undefined);
      await mount({ onDelete });
      click(deleteBtn('ข้าวมันไก่'));
      click(deleteBtn('ข้าวมันไก่'));
      expect(animate).toHaveBeenCalledWith([{ opacity: 1 }, { opacity: 0 }], expect.objectContaining({ fill: 'forwards' }));
      expect(onDelete).not.toHaveBeenCalled();
      await act(async () => { finish(); await Promise.resolve(); await Promise.resolve(); });
      expect(onDelete).toHaveBeenCalledWith('t1');
      await act(() => new Promise(r => setTimeout(r, 150)));
      expect(fade.cancel).toHaveBeenCalled(); // the parent never removed the row
    } finally {
      delete (HTMLElement.prototype as any).animate;
    }
  });

});

describe('DayDetailModal — day note', () => {

  it('adds a note: ghost button → input → Enter saves (date, text, icon) and collapses', async () => {
    const onNote = vi.fn().mockResolvedValue(true);
    await mount({ transactions: [], handleDayNoteChange: onNote });
    click(byText('button', '+ โน้ต'));
    expect(document.activeElement).toBe(noteInput());

    type(noteInput(), '  วันเกิด  ');
    key(noteInput()!, 'Enter');
    await flushAll();

    expect(onNote).toHaveBeenCalledWith(DAY, 'วันเกิด', ''); // trimmed
    expect(noteInput()).toBeNull();
  });

  it('keeps the editor open with the typed text and an error when saving fails', async () => {
    const onNote = vi.fn().mockResolvedValue(false);
    await mount({ transactions: [], handleDayNoteChange: onNote });
    click(byText('button', '+ โน้ต'));
    type(noteInput(), 'วันเกิด');
    key(noteInput()!, 'Enter');
    await flushAll();

    expect(noteInput()).not.toBeNull();
    expect(noteInput()!.value).toBe('วันเกิด');
    expect(noteInput()!.getAttribute('aria-invalid')).toBe('true');
    expect(document.body.textContent).toContain('บันทึกโน้ตไม่สำเร็จ');
  });

  it('clears an existing note by saving empty text (the icon is passed along for the server to drop)', async () => {
    const onNote = vi.fn().mockResolvedValue(true);
    await mount({ transactions: [], dayNotes: { [DAY]: { text: 'วันเกิดแม่', icon: 'cake' } }, handleDayNoteChange: onNote });
    click(q('button[aria-label="แก้ไขโน้ต: วันเกิดแม่"]'));
    expect(noteInput()!.value).toBe('วันเกิดแม่');

    type(noteInput(), '');
    key(noteInput()!, 'Enter');
    await flushAll();
    expect(onNote).toHaveBeenCalledWith(DAY, '', 'cake');
  });

});
