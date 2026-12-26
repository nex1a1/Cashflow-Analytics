// @vitest-environment jsdom
import type { Mock } from 'vitest';
type AnyMock = Mock<(...args: any[]) => any>;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import DayTypesCard, { DayTypesCardProps } from '../components/DayTypesCard';
import { click, key, type } from '@/test-utils/dom';
import { dayType } from './fixtures';

let root: Root | null = null;
let container: HTMLElement | null = null;
let props: DayTypesCardProps;
const mount = (dayTypeConfig = [dayType('work', { label: 'วันทำงาน', isDefault: true }), dayType('off', { label: 'วันหยุด', isDefault: true }), dayType('ot', { label: 'โอที' })], counts: Record<string, number> | null = null) => {
  props = { dayTypeConfig, counts, handleAddDayType: vi.fn(), handleReorderDayTypes: vi.fn(), handleDayTypeConfigChange: vi.fn(async () => true), handleDeleteDayType: vi.fn() };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<DayTypesCard {...props} />));
};
const inputs = () => [...container!.querySelectorAll<HTMLInputElement>('input[type="text"]')];
const btn = (label: string) => container!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); });
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  vi.useRealTimers();
});

describe('DayTypesCard editing', () => {
  it('↓ on the grip sends the whole new order', () => {
    mount();
    key(container!.querySelector('[data-grip="work"]')!, 'ArrowDown');
    expect((props.handleReorderDayTypes as AnyMock).mock.calls).toEqual([[['off', 'work', 'ot']]]);
  });

  it('a new label is saved on Enter with the id and field', async () => {
    mount();
    act(() => inputs()[2].focus());
    type(inputs()[2], 'โอทีวันหยุด');
    await act(async () => { inputs()[2].blur(); });
    expect(props.handleDayTypeConfigChange).toHaveBeenCalledWith('ot', 'label', 'โอทีวันหยุด');
  });
});

describe('DayTypesCard delete', () => {
  it('a type that calendar days use cannot be deleted, and says how many', () => {
    mount(undefined, { ot: 7 });
    const del = btn('ลบไม่ได้ มี 7 วันในปฏิทินใช้อยู่: โอที');
    expect(del.disabled).toBe(true);
  });

  it('deleting takes two clicks and sends the id', () => {
    mount();
    click(btn('ลบประเภทวัน: โอที'));
    expect(props.handleDeleteDayType).not.toHaveBeenCalled();
    click(container!.querySelector('button[aria-label="กดอีกครั้งเพื่อยืนยันลบ: โอที"]'));
    expect(props.handleDeleteDayType).toHaveBeenCalledWith('ot');
  });

});
