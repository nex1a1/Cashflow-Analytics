// @vitest-environment jsdom
import type { Mock } from 'vitest';
type AnyMock = Mock<(...args: any[]) => any>;
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import ColorPicker from '@/components/shared/ColorPicker';
import { click, key, type, q } from '@/test-utils/dom';

let root: Root | null = null;
let container: HTMLElement | null = null;
let onChange: AnyMock;
let color = '#336699';
const render = () => act(() => root!.render(<ColorPicker color={color} onChange={onChange as never} />));
const mount = (c = '#336699') => {
  color = c;
  onChange = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  render();
};
const trigger = () => container!.querySelector<HTMLButtonElement>('button[aria-label="เลือกสี"]')!;
const open = () => click(trigger());
const hexBox = () => q<HTMLInputElement>('input[aria-label="รหัสสี HEX"]')!;

const setScroll = (x: number, y: number) => {
  Object.defineProperty(window, 'scrollX', { value: x, configurable: true });
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
};

beforeEach(() => { setScroll(0, 0); });
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('ColorPicker custom colour', () => {

  const leaveHex = () => act(() => { hexBox().focus(); hexBox().blur(); });

  // Other screens append two digits for transparency ("#RRGGBB35"); "#f00" + "35" is not a colour, so a short colour is stored as six digits.

  it('moving about in the browser colour picker stores nothing until it is closed', () => {
    mount();
    open();
    const native = q<HTMLInputElement>('input[type="color"]')!;
    type(native, '#111111');
    type(native, '#222222');
    expect(onChange).not.toHaveBeenCalled();
    act(() => { native.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(onChange.mock.calls).toEqual([['#222222']]);
  });

  it('other keys in the box do not store a short colour', () => {
    mount();
    open();
    type(hexBox(), '#0af');
    key(hexBox(), 'a');
    key(hexBox(), 'Tab');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('Enter stores a short colour too', () => {
    mount();
    open();
    type(hexBox(), '#0af');
    key(hexBox(), 'Enter');
    expect(onChange).toHaveBeenCalledWith('#00aaff');
  });

  it('leaving the box right after a six-digit colour was stored does not store it again', () => {
    mount();
    open();
    type(hexBox(), '#ff0000');
    color = '#ff0000'; // the parent took it
    render();
    leaveHex();
    expect(onChange).toHaveBeenCalledTimes(1);
  });

});
