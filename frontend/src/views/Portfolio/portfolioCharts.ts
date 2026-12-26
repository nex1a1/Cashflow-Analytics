import { AssetKind, Portfolio, PortfolioAsset, PortfolioSnapshot } from '@/types';
import type { ThemeToken } from '@/constants/theme';
import { addMonthsClamped } from '@/utils/countdown';
import { ASSET_KIND_LABELS, isGoldKind } from '@/utils/portfolioHelpers';

/** ทองใช้สีทองเสมอ (ก้อนแรกทองสด ก้อนต่อไปทองเข้ม) */
const GOLD_TOKENS: ThemeToken[] = ['gold', 'warn-700'];
/** ที่เหลือไล่ตามลำดับ — เลี่ยงเขียว/แดง (กำไร/ปัญหา) และเทา/ขาว (ต้นทุน/ขาดทุน) */
const ASSET_TOKENS: ThemeToken[] = ['info', 'orange', 'purple', 'info-700', 'orange-700'];
const OVERFLOW_TOKEN: ThemeToken = 'gray-600'; // เกินชุดสี = เทาเข้ม ไม่วนซ้ำให้เข้าใจผิดว่าเป็นตัวเดียวกัน

/** สีประจำสินทรัพย์ (ใช้ร่วมกันทั้งวงกลมสัดส่วน ตาราง และหน้าจัดการ) */
export const assetColorMap = (assets: { id: string; kind: AssetKind }[]): Record<string, ThemeToken> => {
  let gold = 0;
  let other = 0;
  return Object.fromEntries(assets.map(a => [a.id, (isGoldKind(a.kind) ? GOLD_TOKENS[gold++] : ASSET_TOKENS[other++]) ?? OVERFLOW_TOKEN]));
};

/** สีประจำประเภท — ผูกกับประเภท ไม่ใช่อันดับ สัดส่วนเปลี่ยนแล้วสีไม่สลับ */
export const KIND_COLORS: Record<AssetKind, ThemeToken> = {
  gold_bar: 'gold',
  gold_ornament: 'warn-700',
  us_stock: 'info',
  th_stock: 'purple',
  crypto: 'orange',
  fund: 'info-700',
  other: 'gray-600',
};

export interface InvestedPoint {
  date: string; // YYYY-MM-DD
  invested: number; // เงินลงทุนสุทธิสะสม (ซื้อ − ขาย) หน่วยบาท
}

/** เงินลงทุนสุทธิสะสมตามวันที่ซื้อขาย (วันที่เดียวกันรวมเป็นจุดเดียว) */
export function buildInvestedSeries(assets: PortfolioAsset[]): InvestedPoint[] {
  const byDate = new Map<string, number>();
  for (const a of assets) {
    for (const t of a.trades) byDate.set(t.date, (byDate.get(t.date) ?? 0) + (t.side === 'sell' ? -t.amount : t.amount));
  }
  let running = 0;
  return [...byDate.keys()].sort().map(date => {
    running += byDate.get(date)!;
    return { date, invested: running };
  });
}

export interface AllocationItem {
  id: string;
  name: string;
  value: number;
  pct: number; // 0-100
  priced: boolean; // false = ยังไม่มีราคา ใช้ต้นทุนแทน
}

/** สัดส่วนพอร์ตตามมูลค่าตลาด (ถ้าไม่มีราคาใช้ต้นทุน) เฉพาะสินทรัพย์ที่ยังถืออยู่ เรียงมากไปน้อย */
export function buildAllocation(portfolio: Portfolio): AllocationItem[] {
  const held = portfolio.assets
    .filter(a => a.units > 0)
    .map(a => ({ id: a.id, name: a.name, value: a.marketValue ?? a.cost, priced: a.marketValue != null }));
  const total = held.reduce((s, a) => s + a.value, 0);
  return held
    .map(a => ({ ...a, pct: total > 0 ? (a.value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
}

/** สัดส่วนพอร์ตรวมตามประเภทสินทรัพย์ (ทอง/หุ้น/คริปโต…) — id = ชนิดสินทรัพย์ */
export function buildAllocationByKind(portfolio: Portfolio): AllocationItem[] {
  const kindOf = new Map(portfolio.assets.map(a => [a.id, a.kind]));
  const byKind = new Map<string, { value: number; priced: boolean }>();
  for (const a of buildAllocation(portfolio)) {
    const kind = kindOf.get(a.id)!;
    const cur = byKind.get(kind) ?? { value: 0, priced: true };
    byKind.set(kind, { value: cur.value + a.value, priced: cur.priced && a.priced });
  }
  const total = [...byKind.values()].reduce((s, k) => s + k.value, 0);
  return [...byKind.entries()]
    .map(([kind, k]) => ({ id: kind, name: ASSET_KIND_LABELS[kind as keyof typeof ASSET_KIND_LABELS], value: k.value, priced: k.priced, pct: total > 0 ? (k.value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
}

/**
 * ประวัติมูลค่าที่จดไว้ + จุดของวันนี้จากตัวเลขสดตอนนี้ (ซื้อขาย/กรอกราคาแล้วกราฟปลายทางตรงทันที ไม่ต้องรอจดรอบถัดไป)
 * ไม่มีประวัติและพอร์ตว่าง → [] (กราฟแสดงข้อความแทน)
 */
export function withLivePoint(history: PortfolioSnapshot[], totals: { marketValue: number; cost: number }, today: string): PortfolioSnapshot[] {
  const past = history.filter(h => h.date !== today);
  if (past.length === 0 && totals.marketValue === 0 && totals.cost === 0) return [];
  return [...past, { date: today, marketValue: totals.marketValue, cost: totals.cost }];
}

export interface ValuePoint {
  date: string; // YYYY-MM-DD
  value: number | null; // null = วันที่ซื้อขายแต่ไม่ได้จดมูลค่าไว้ (มีแค่เส้นเงินลงทุน)
  invested: number;
}

/**
 * มูลค่าพอร์ต + เงินลงทุนสุทธิ (ซื้อ − ขาย) บนวันชุดเดียวกัน เริ่มที่วันแรกที่จดมูลค่าไว้
 * ช่องว่างของสองเส้น = กำไร/ขาดทุน รวมส่วนที่ขายไปแล้ว · ตัวที่ถืออยู่แต่ไม่มีราคาไม่นับทั้งสองฝั่ง (มูลค่าไม่มีมัน ถ้านับเงินลงทุนจะดูขาดทุนเกินจริง)
 */
export function buildValueSeries(portfolio: Portfolio, today: string): ValuePoint[] {
  const values = withLivePoint(portfolio.history, portfolio.totals, today);
  if (values.length === 0) return [];
  const invested = buildInvestedSeries(portfolio.assets.filter(a => a.units <= 0 || a.marketValue != null));
  const valueOn = new Map(values.map(v => [v.date, v.marketValue]));
  const start = values[0].date;
  const dates = new Set([...valueOn.keys(), ...invested.map(p => p.date).filter(d => d > start && d < today)]);
  let i = 0;
  let running = 0;
  return [...dates].sort().map(date => {
    while (i < invested.length && invested[i].date <= date) running = invested[i++].invested;
    return { date, value: valueOn.get(date) ?? null, invested: running };
  });
}

export const CHART_RANGES = [
  { id: '1m', label: '1 เดือน', months: 1 },
  { id: '3m', label: '3 เดือน', months: 3 },
  { id: '1y', label: '1 ปี', months: 12 },
  { id: 'all', label: 'ทั้งหมด', months: null },
] as const;
export type ChartRange = typeof CHART_RANGES[number]['id'];

/**
 * ตัดกราฟเหลือช่วงล่าสุด เริ่มที่จุดที่จดมูลค่าไว้ล่าสุด ณ วันเริ่มช่วงหรือก่อนหน้า (วันนั้นอาจไม่ได้เปิดแอป)
 * null = ประวัติยังไม่ยาวกว่าช่วงนี้ (ผลจะเท่ากับ "ทั้งหมด")
 */
export function sliceRange(series: ValuePoint[], range: ChartRange, today: string): ValuePoint[] | null {
  const months = CHART_RANGES.find(r => r.id === range)!.months;
  if (months == null) return series;
  const start = addMonthsClamped(today, -months);
  if (series.length === 0 || series[0].date >= start) return null;
  return series.slice(series.map(p => p.value != null && p.date <= start).lastIndexOf(true));
}

/** กำไร/ขาดทุนที่เปลี่ยนไปจากจุดแรกถึงจุดสุดท้าย (มูลค่า − เงินลงทุนสุทธิ จึงไม่นับเงินที่ซื้อเพิ่ม/ขายออก) */
export function gainChange(series: ValuePoint[]): number | null {
  const first = series[0];
  const last = series.at(-1);
  if (!first || !last || first.value == null || last.value == null) return null;
  return Math.round(((last.value - last.invested) - (first.value - first.invested)) * 100) / 100;
}
