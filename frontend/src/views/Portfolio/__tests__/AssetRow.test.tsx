// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import AssetRow from '../AssetRow';
import { click } from '@/test-utils/dom';
import { mkAsset, trade } from './fixtures';
import type { PortfolioAsset } from '@/types';

const setPrice = vi.fn(async () => true);
const onTrade = vi.fn();

let root: Root | null = null;
let container: HTMLElement | null = null;
const mount = (asset: PortfolioAsset, props: { weight?: number | null; priceError?: string; color?: string } = {}) => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(
    <table><tbody>
      <AssetRow asset={asset} onSetPrice={setPrice} onTrade={onTrade} onEdit={vi.fn()} color={props.color ?? '#112233'} weight={props.weight === undefined ? null : props.weight} priceError={props.priceError} />
    </tbody></table>,
  ));
};
const cells = () => [...container!.querySelectorAll('tr')[0].querySelectorAll('td')];
const cellText = (i: number) => cells()[i].textContent ?? '';
const btn = (label: string) => container!.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

beforeEach(() => { setPrice.mockClear(); onTrade.mockClear(); });
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
});

describe('AssetRow weight column', () => {

  it('rounds the percentage and sizes the bar to it', () => {
    mount(mkAsset('a'), { weight: 45.6 });
    expect(cellText(1)).toBe('46%');
    expect(cells()[1].querySelector<HTMLElement>('.h-full')!.style.width).toBe('45.6%');
  });

});

describe('AssetRow holding column', () => {

  it('gold also shows the grams (1 baht-gold = 15.244 g)', () => {
    mount(mkAsset('a', { kind: 'gold_bar', units: 2, unitLabel: 'บาททอง' }));
    expect(cellText(2)).toContain('2 บาททอง');
    expect(cellText(2)).toContain('≈ 30.488 กรัม');
    act(() => root!.unmount()); container!.remove();
    mount(mkAsset('b', { kind: 'gold_ornament', units: 1, unitLabel: 'บาททอง' }));
    expect(cellText(2)).toContain('≈ 15.244 กรัม');
  });

  it('sold-out vs never-traded wording', () => {
    mount(mkAsset('a', { units: 0, trades: [trade('t', '2026-01-01', 'buy', 1, 10)] }));
    expect(cellText(2)).toBe('ขายหมดแล้ว');
    act(() => root!.unmount()); container!.remove();
    mount(mkAsset('b', { units: 0, trades: [] }));
    expect(cellText(2)).toBe('ยังไม่มีรายการ');
  });
});

describe('AssetRow money columns', () => {
  it('average cost: a dash when unknown', () => {
    mount(mkAsset('a', { avgCostPerUnit: null }));
    expect(cellText(3)).toBe('–');
    act(() => root!.unmount()); container!.remove();
    mount(mkAsset('b', { avgCostPerUnit: 1234.5 }));
    expect(cellText(3)).toBe('1,234.50');
  });

  it('market value: dash when unpriced', () => {
    mount(mkAsset('a', { marketValue: null }));
    expect(cellText(5)).toBe('–');
    act(() => root!.unmount()); container!.remove();
    mount(mkAsset('b', { marketValue: 9876.5 }));
    expect(cellText(5)).toBe('9,876.50');
  });
});

describe('AssetRow profit and loss', () => {
  it('unrealised gain: plus sign, percentage and the income colour', () => {
    mount(mkAsset('a', { unrealized: 1200, unrealizedPct: 12.345 }));
    expect(cellText(6)).toBe('+1,200.00+12.35%');
    expect(cells()[6].classList.contains('text-income')).toBe(true);
  });

  it('unrealised loss: no plus, no red - a soft grey', () => {
    mount(mkAsset('a', { unrealized: -300, unrealizedPct: -3 }));
    expect(cellText(6)).toBe('−300.00−3.00%');
    expect(cells()[6].classList.contains('text-ink-soft')).toBe(true);
    expect(cells()[6].classList.contains('text-expense')).toBe(false);
  });

  it('known amount but no percentage (zero cost): the amount only', () => {
    mount(mkAsset('a', { unrealized: 50, unrealizedPct: null }));
    expect(cellText(6)).toBe('+50.00');
  });

  it('a break-even position shows 0.00 with the neutral colour and no plus', () => {
    mount(mkAsset('a', { unrealized: 0, unrealizedPct: 0 }));
    expect(cellText(6)).toBe('0.000.00%');
    expect(cells()[6].classList.contains('text-ink-display')).toBe(true);
  });

  it('realised: dash at zero, plus for gain, minus for loss', () => {
    mount(mkAsset('a', { realized: 0 }));
    expect(cellText(7)).toBe('–');
    act(() => root!.unmount()); container!.remove();
    mount(mkAsset('b', { realized: 250 }));
    expect(cellText(7)).toBe('+250.00');
    expect(cells()[7].classList.contains('text-income')).toBe(true);
    act(() => root!.unmount()); container!.remove();
    mount(mkAsset('c', { realized: -75 }));
    expect(cellText(7)).toBe('−75.00');
    expect(cells()[7].classList.contains('text-ink-soft')).toBe(true);
  });
});

describe('AssetRow trade buttons', () => {
  it('ซื้อ and ขาย hand the asset id and side to onTrade', () => {
    mount(mkAsset('a1', { name: 'ทองเก็บ', units: 1 }));
    click(btn('บันทึกซื้อ ทองเก็บ'));
    click(btn('บันทึกขาย ทองเก็บ'));
    expect(onTrade.mock.calls).toEqual([['a1', 'buy'], ['a1', 'sell']]);
  });

  it('ขาย is disabled when nothing is held; ซื้อ is always available', () => {
    mount(mkAsset('a1', { name: 'X', units: 0 }));
    expect(btn('บันทึกขาย X').disabled).toBe(true);
    expect(btn('บันทึกซื้อ X').disabled).toBe(false);
    click(btn('บันทึกขาย X'));
    expect(onTrade).not.toHaveBeenCalled();
  });

});
