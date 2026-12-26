// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import NameInput, { type NameInputProps } from '../components/NameInput';
import { byText, click, flush, key, q, type } from '@/test-utils/dom';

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

let onSave: ReturnType<typeof vi.fn>;
const show = (p: Partial<NameInputProps> = {}, save: () => unknown = async () => true) => {
  onSave = vi.fn(save);
  mount(<NameInput value="เดิม" label="ชื่อ" requiredMessage="ต้องมีชื่อ" onSave={onSave as never} {...p} />);
  act(() => input().focus());
};
const input = () => q<HTMLInputElement>('input')!;
const blur = async () => { act(() => input().blur()); await flush(); };

describe('NameInput', () => {
  it('typing alone never saves: half a name must not reach the database', async () => {
    show();
    type(input(), 'ให');
    await flush();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Enter saves once, trimmed, and leaves the field', async () => {
    show();
    type(input(), ' ใหม่ ');
    key(input(), 'Enter');
    await flush();
    expect(onSave.mock.calls).toEqual([['ใหม่']]);
    expect(document.activeElement).not.toBe(input());
  });

  it('leaving the field saves; an unchanged name does not', async () => {
    show();
    type(input(), 'ใหม่');
    await blur();
    expect(onSave).toHaveBeenCalledTimes(1);
    onSave.mockClear();
    type(input(), 'เดิม');
    await blur();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Esc puts the saved name back and nothing is saved', async () => {
    show();
    type(input(), 'ใหม่');
    key(input(), 'Escape');
    await blur();
    expect(input().value).toBe('เดิม');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('a blank name is refused, and leaving restores the saved one', async () => {
    show();
    type(input(), '  ');
    expect(container!.textContent).toContain('ต้องมีชื่อ');
    key(input(), 'Enter');
    await blur();
    expect(input().value).toBe('เดิม');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('a refused save keeps the typed text and can be tried again', async () => {
    show({}, async () => false);
    type(input(), 'ใหม่');
    await blur();
    expect(input().value).toBe('ใหม่');
    expect(container!.textContent).toContain('บันทึกไม่สำเร็จ');
    act(() => input().focus());
    await blur();
    expect(onSave).toHaveBeenCalledTimes(2);
  });

  it('a name with a warning is saved only after it is confirmed', async () => {
    show({ warn: () => 'ยอดจะหาย' });
    type(input(), 'ใหม่');
    await blur();
    expect(onSave).not.toHaveBeenCalled();
    expect(container!.textContent).toContain('ยอดจะหาย');
    click(byText('button', 'ใช้ชื่อใหม่'));
    await flush();
    expect(onSave.mock.calls).toEqual([['ใหม่']]);
  });

  it('the warning can be answered with the old name', async () => {
    show({ warn: () => 'ยอดจะหาย' });
    type(input(), 'ใหม่');
    await blur();
    click(byText('button', 'ใช้ชื่อเดิม'));
    expect(input().value).toBe('เดิม');
    expect(onSave).not.toHaveBeenCalled();
  });
});
