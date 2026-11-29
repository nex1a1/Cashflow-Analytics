// @vitest-environment jsdom
import React, { useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { act } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { click } from '@/test-utils/dom';
import DatePicker, { DatePickerProps } from '../DatePicker';

let root: Root | null = null;
let host: HTMLDivElement | null = null;
let onChange = vi.fn();

function Harness({ initial, ...rest }: Omit<DatePickerProps, 'value' | 'onChange'> & { initial: string }) {
  const [v, setV] = useState(initial);
  return <DatePicker {...rest} value={v} onChange={x => { onChange(x); setV(x); }} />;
}
const render = (props: Omit<DatePickerProps, 'value' | 'onChange'> & { initial: string }, wrap?: (el: React.ReactElement) => React.ReactElement) => {
  onChange = vi.fn();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const el = <Harness {...props} />;
  act(() => root!.render(wrap ? wrap(el) : el));
};

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null; host = null;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const trigger = () => host!.querySelector<HTMLButtonElement>('button')!;
const popover = () => host!.querySelector<HTMLElement>('div.w-80');
const open = () => click(trigger());
const cells = () => [...popover()!.querySelectorAll<HTMLButtonElement>('div.gap-y-0\\.5 > button')];
const day = (d: number) => cells().find(b => b.querySelector('span:not([class])')?.textContent === String(d))!;
const chips = () => [...popover()!.querySelectorAll('span.rounded-pill.bg-accent\\/15')].map(c => c.textContent);

const mouse = (el: Element, type: string, init: MouseEventInit = {}) =>
  act(() => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, ...init })); });
const press = (el: Element) => mouse(el, 'mousedown');
const release = () => act(() => { window.dispatchEvent(new MouseEvent('mouseup')); });
const pin = (iso: string) => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(iso)); };

describe('several dates (allowAll)', () => {
  // 'ALL' opens on today's month: pin it to October, where these days are
  beforeEach(() => pin('2026-10-09T10:00:00'));
  const props = { allowAll: true, placeholder: 'วันที่' };

  it('press + release on a day toggles it, and nothing is sent until confirm', () => {
    render({ initial: 'ALL', ...props });
    open();
    press(day(15)); release(); mouse(day(15), 'click', { detail: 1 });
    expect(chips()).toEqual(['15 ต.ค.']);
    expect(onChange).not.toHaveBeenCalled();
    press(day(15)); release(); mouse(day(15), 'click', { detail: 1 });
    expect(chips()).toEqual([]);
  });

});

