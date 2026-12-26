import { describe, it, expect } from 'vitest';
import { assetColorMap, buildInvestedSeries, buildValueSeries, buildAllocation, buildAllocationByKind, withLivePoint, sliceRange, gainChange } from '../portfolioCharts';
import type { Portfolio, PortfolioAsset } from '@/types';

const trade = (date: string, side: 'buy' | 'sell', amount: number) => ({ id: date + side + amount, date, side, units: 1, amount, pricePerUnit: amount, description: '' });
const asset = (id: string, over: Partial<PortfolioAsset>): PortfolioAsset => ({
  id, name: id, kind: 'us_stock', symbol: null, unitLabel: null, autoPrice: true, units: 1, cost: 100, avgCostPerUnit: 100,
  price: null, priceAt: null, priceSource: null, marketValue: null, unrealized: null, unrealizedPct: null, realized: 0, oversold: false, trades: [], ...over,
});

describe('portfolioCharts', () => {
  it('เงินลงทุนสุทธิสะสม: รวมวันเดียวกัน เรียงตามวัน ขายหักออก', () => {
    const s = buildInvestedSeries([
      asset('a', { trades: [trade('2026-09-10', 'buy', 500), trade('2026-09-01', 'buy', 1000)] }),
      asset('b', { trades: [trade('2026-09-10', 'buy', 200), trade('2026-09-20', 'sell', 300)] }),
    ]);
    expect(s).toEqual([
      { date: '2026-09-01', invested: 1000 },
      { date: '2026-09-10', invested: 1700 },
      { date: '2026-09-20', invested: 1400 },
    ]);
  });

  it('มูลค่าเทียบเงินลงทุน: เริ่มวันแรกที่จด ยกยอดซื้อขายก่อนหน้ามา วันซื้อขายที่ไม่ได้จดมูลค่าเป็น null', () => {
    const p = {
      assets: [
        asset('a', { marketValue: 1500, trades: [trade('2026-08-01', 'buy', 1000), trade('2026-09-10', 'buy', 200)] }),
        asset('sold', { units: 0, trades: [trade('2026-08-01', 'buy', 100), trade('2026-08-02', 'sell', 150)] }),
        asset('unpriced', { marketValue: null, trades: [trade('2026-08-01', 'buy', 9999)] }),
      ],
      history: [{ date: '2026-09-01', marketValue: 1300, cost: 1000 }],
      totals: { marketValue: 1500, cost: 1200 },
    } as Portfolio;
    expect(buildValueSeries(p, '2026-09-20')).toEqual([
      { date: '2026-09-01', value: 1300, invested: 950 },
      { date: '2026-09-10', value: null, invested: 1150 },
      { date: '2026-09-20', value: 1500, invested: 1150 }, // 350 = กำไรที่ยังไม่ขาย 300 + ขายแล้ว 50
    ]);
  });

  it('สีประจำตัว: ทองได้สีทองเสมอไม่ว่าอยู่ลำดับไหน และไม่มีสีซ้ำในชุด เกินชุดเป็นเทา', () => {
    const c = assetColorMap([...['s1', 's2', 's3', 's4', 's5'].map(id => asset(id, {})), asset('g', { kind: 'gold_bar' }), asset('s6', {}), asset('s7', {})]);
    expect(c.g).toBe('gold');
    expect(new Set(['s1', 's2', 's3', 's4', 's5', 'g'].map(id => c[id])).size).toBe(6);
    expect([c.s6, c.s7]).toEqual(['gray-600', 'gray-600']);
  });

  it('สัดส่วนพอร์ต: ใช้มูลค่าตลาด ไม่มีราคาใช้ต้นทุน ตัดสินทรัพย์ที่ขายหมดแล้ว เรียงมากไปน้อย', () => {
    const p = { assets: [
      asset('x', { marketValue: 300 }),
      asset('y', { marketValue: null, cost: 100 }),
      asset('gone', { units: 0, marketValue: 999 }),
    ] } as Portfolio;
    const a = buildAllocation(p);
    expect(a.map(i => i.id)).toEqual(['x', 'y']);
    expect(a[0].pct).toBeCloseTo(75);
    expect(a[1].priced).toBe(false);
  });

  it('สัดส่วนตามประเภท: รวมสินทรัพย์ชนิดเดียวกัน ป้ายเป็นชื่อประเภท priced = ทุกตัวมีราคา', () => {
    const p = { assets: [
      asset('g1', { kind: 'gold_bar', marketValue: 300 }),
      asset('g2', { kind: 'gold_bar', marketValue: null, cost: 100 }),
      asset('s', { kind: 'us_stock', marketValue: 600 }),
      asset('gone', { kind: 'crypto', units: 0, marketValue: 999 }),
    ] } as Portfolio;
    const k = buildAllocationByKind(p);
    expect(k.map(i => [i.id, i.name, i.value])).toEqual([['us_stock', 'หุ้นสหรัฐ', 600], ['gold_bar', 'ทองคำแท่ง', 400]]);
    expect(k[0].pct).toBeCloseTo(60);
    expect([k[0].priced, k[1].priced]).toEqual([true, false]);
  });

  it('สัดส่วน: มูลค่ารวมเป็นศูนย์ ได้ 0% ไม่ใช่ NaN (ทั้งรายตัวและรายประเภท)', () => {
    const p = { assets: [asset('z', { marketValue: 0, cost: 0 })] } as Portfolio;
    expect(buildAllocation(p)[0].pct).toBe(0);
    expect(buildAllocationByKind(p)[0].pct).toBe(0);
  });

  it('ประวัติมูลค่า: มีแค่ต้นทุน (ไม่มีมูลค่า) ก็ยังมีจุดของวันนี้ · มีประวัติเก่าก็ไม่ว่างแม้ตัวเลขสดเป็นศูนย์', () => {
    expect(withLivePoint([], { marketValue: 0, cost: 50 }, '2026-09-30')).toEqual([{ date: '2026-09-30', marketValue: 0, cost: 50 }]);
    expect(withLivePoint([{ date: '2026-09-29', marketValue: 10, cost: 9 }], { marketValue: 0, cost: 0 }, '2026-09-30')).toEqual([
      { date: '2026-09-29', marketValue: 10, cost: 9 },
      { date: '2026-09-30', marketValue: 0, cost: 0 },
    ]);
  });

  it('ประวัติมูลค่า: จุดของวันนี้มาจากตัวเลขสด แทนที่ของที่จดไว้วันเดียวกัน · ว่างทั้งหมด = []', () => {
    const h = [{ date: '2026-09-29', marketValue: 100, cost: 90 }, { date: '2026-09-30', marketValue: 110, cost: 90 }];
    expect(withLivePoint(h, { marketValue: 120, cost: 95 }, '2026-09-30')).toEqual([
      { date: '2026-09-29', marketValue: 100, cost: 90 },
      { date: '2026-09-30', marketValue: 120, cost: 95 },
    ]);
    expect(withLivePoint([], { marketValue: 0, cost: 0 }, '2026-09-30')).toEqual([]);
  });
});

describe('ช่วงเวลาของกราฟ', () => {
  const pt = (date: string, value: number | null, invested: number) => ({ date, value, invested });
  const series = [pt('2026-09-01', 100, 100), pt('2026-10-20', 150, 120), pt('2026-10-28', null, 200), pt('2026-11-10', 240, 200), pt('2026-11-30', 260, 220)];

  it('เริ่มที่จุดที่จดมูลค่าไว้ล่าสุดก่อนวันเริ่มช่วง ข้ามวันที่ไม่มีมูลค่า', () => {
    expect(sliceRange(series, '1m', '2026-11-30')!.map(p => p.date)).toEqual(['2026-10-20', '2026-10-28', '2026-11-10', '2026-11-30']);
    expect(sliceRange(series, 'all', '2026-11-30')).toBe(series);
  });

  it('ประวัติไม่ยาวกว่าช่วง = null (รวมกรณีเริ่มวันเดียวกันพอดี)', () => {
    expect(sliceRange(series, '3m', '2026-11-30')).toBeNull();
    expect(sliceRange(series, '3m', '2026-12-01')).toBeNull();
    expect(sliceRange(series, '3m', '2026-12-02')).not.toBeNull();
    expect(sliceRange([], '1m', '2026-11-30')).toBeNull();
  });

  it('กำไรที่เปลี่ยนไปไม่นับเงินที่ซื้อเพิ่ม และติดลบได้', () => {
    expect(gainChange(sliceRange(series, '1m', '2026-11-30')!)).toBe(10); // กำไร 30 → 40 ทั้งที่มูลค่าเพิ่ม 110
    expect(gainChange([pt('2026-11-01', 130.1, 100), pt('2026-11-30', 220, 200)])).toBe(-10.1);
    expect(gainChange([])).toBeNull();
  });
});
