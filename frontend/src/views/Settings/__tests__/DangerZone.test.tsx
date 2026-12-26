// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import DangerZone from '../components/DangerZone';
import { byText, click, flush, q, type } from '@/test-utils/dom';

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

const button = () => byText('button', 'ล้างข้อมูลทั้งหมด') as HTMLButtonElement;

describe('DangerZone', () => {
  it('clicks alone never wipe: the phrase has to be typed in full', async () => {
    const wipe = vi.fn(async () => {});
    mount(<DangerZone handleDeleteAllData={wipe} />);
    click(button()); click(button());
    type(q('input'), 'ลบ');
    expect(button().disabled).toBe(true);
    expect(wipe).not.toHaveBeenCalled();
    type(q('input'), 'ลบทั้งหมด');
    click(button());
    await flush();
    expect(wipe).toHaveBeenCalledTimes(1);
    expect(button().disabled).toBe(true); // armed again only by typing again
  });

  it('says what goes, what stays, and that a copy is kept', () => {
    mount(<DangerZone handleDeleteAllData={() => {}} />);
    const text = container!.textContent!;
    expect(text).toContain('ประวัติมูลค่าพอร์ต');
    expect(text).toContain('ไม่ลบ:');
    expect(text).toContain('สำรองไฟล์');
  });
});
