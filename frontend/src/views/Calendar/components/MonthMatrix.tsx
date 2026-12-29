import React from 'react';
import { getCalendarHeatLevel } from '@/utils/calendarHeat';
import type { PeriodUnitView, UnitDayTypeRow } from '../utils/periodUnits';
import { formatBaht, formatBahtShort, formatThaiDayMonth, THAI_MONTHS_SHORT } from '../../../utils/formatters';
import { parseDateStrToObj } from '../../../utils/dateHelpers';
import { cycleRange, cycleRangeLabel } from '../../../utils/payCycle';
import { ALLOCATION_COLORS, contrast, readable, tc } from '@/constants/theme';
import type { DayType } from '../../../types';

/** What the multi view's day cells are coloured by: the ฿/day heat, or the day type. */
export type CalendarPaint = 'spend' | 'type';

/** Colour-only day cells: the fixed ฿/day steps of getCalendarHeatLevel, strong enough to read with no number on them. */
export const MATRIX_HEAT: Record<number, string> = {
  1: 'bg-line-strong',
  2: 'bg-warn/60',
  3: 'bg-expense/60',
  4: 'bg-expense',
};

/** Text on a day filled with its type's own colour: whichever of canvas / white reads better on it. */
export const textOn = (hex: string): string => {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return tc('ink-display');
  return contrast(hex, tc('canvas')) >= contrast(hex, tc('ink-display')) ? tc('canvas') : tc('ink-display');
};

/**
 * Day cells are many small buttons: no colour fade (a period swap or a paint switch would ripple across hundreds of
 * them) and a hover ring instead of a brightness filter, which flickered as the pointer crossed the grid.
 */
const CELL_BASE = 'relative h-[22px] min-w-0 cursor-pointer transition-none hover:shadow-[inset_0_0_0_1px_rgb(var(--ink-display))]';

const DAY_MS = 86_400_000;
const COLS = 31;
/** label · 31 days · then 420px: expense (bar + amount) · income · leftover, or one count column per day type */
const TEMPLATE = {
  spend: `60px repeat(${COLS}, minmax(0, 1fr)) 220px 96px 104px`,
  type: `60px repeat(${COLS}, minmax(0, 1fr)) 420px`,
};

export const round = (v: number) => formatBahtShort(Math.round(v));
const dayDiff = (a: string, b: string) => Math.round((parseDateStrToObj(b).getTime() - parseDateStrToObj(a).getTime()) / DAY_MS);

const Pending = () => <span className="h-3 w-14 bg-surface-elevated animate-pulse" aria-hidden="true" />;

/** Days of each type in a unit, e.g. "ทำงาน 21 · วันหยุด 9"; `compact` shows the count only (label on hover). */
export function TypeCounts({ rows, compact = false, className = '' }: {
  rows: UnitDayTypeRow[]; compact?: boolean; className?: string;
}) {
  return (
    <ul className={`min-w-0 flex items-center gap-2.5 overflow-x-clip whitespace-nowrap ${className}`}>
      {rows.filter(r => r.days > 0).map(r => (
        <li key={r.id} title={`${r.label} ${r.days} วัน`} className="flex items-center gap-1 text-[11px]">
          <i aria-hidden="true" className="w-2.5 h-2.5 shrink-0" style={{ backgroundColor: r.color || undefined }} />
          {!compact && <span style={{ color: readable(r.color) }}>{r.label}</span>}
          <span className="font-mono font-bold tabular-nums text-ink-display">{r.days}</span>
        </li>
      ))}
    </ul>
  );
}

/** One fixed column per day type (the header shows its colour), so the counts line up down the months. */
export function TypeColumns({ types, rows, strong = false }: { types: DayType[]; rows: UnitDayTypeRow[]; strong?: boolean }) {
  const days = new Map(rows.map(r => [r.id, r.days]));
  return (
    <div className="pl-4 grid items-center" style={{ gridTemplateColumns: `repeat(${types.length}, minmax(0, 1fr))` }}>
      {types.map(t => {
        const n = days.get(t.id) ?? 0;
        return (
          <span key={t.id} data-day-type={t.id} title={`${t.label} ${n} วัน`}
            className={`text-center font-mono text-[12px] tabular-nums ${n ? `text-ink-display ${strong ? 'font-black' : 'font-bold'}` : 'text-ink-muted'}`}>
            {n || '·'}
          </span>
        );
      })}
    </div>
  );
}

export function Totals({ exp, need, want, inc, max, pending, strong = false }: {
  exp: number; need: number; want: number; inc: number; max: number; pending: boolean; strong?: boolean;
}) {
  const net = inc - exp;
  const spent = need + want;
  const num = (v: string, cls: string) => pending
    ? <Pending />
    : <span className={`font-mono text-[12px] tabular-nums tracking-tight ${strong ? 'font-black' : 'font-bold'} ${cls}`}>{v}</span>;
  return (
    <>
      <div className="pl-4 flex items-center gap-2 min-w-0">
        <div className="flex-1 h-2 flex overflow-hidden" aria-hidden="true">
          {!pending && max > 0 && spent > 0 && (
            <div className="flex h-full" style={{ width: `${Math.min(100, (exp / max) * 100)}%` }}>
              <div style={{ width: `${(need / spent) * 100}%`, backgroundColor: ALLOCATION_COLORS.need }} />
              <div className="flex-1" style={{ backgroundColor: ALLOCATION_COLORS.want }} />
            </div>
          )}
        </div>
        <span className="w-[84px] shrink-0 text-right">{num(round(exp), 'text-expense')}</span>
      </div>
      <span className="text-right">{num(round(inc), 'text-income')}</span>
      <span className="text-right">{num(round(net), net >= 0 ? 'text-income' : 'text-danger')}</span>
    </>
  );
}

/** Day counts per type over several units. */
export function sumDayTypes(units: PeriodUnitView[]): UnitDayTypeRow[] {
  const by = new Map<string, UnitDayTypeRow>();
  for (const u of units) for (const r of u.dayTypes) {
    const acc = by.get(r.id);
    if (acc) acc.days += r.days; else by.set(r.id, { ...r });
  }
  return [...by.values()];
}

/**
 * Past a year of months / pay cycles: one row each, its days left to right by day of month (cycles from pay day), so a
 * spike day or a heavy month stands out down the column. Painted by spend, a bar under each day shows its day type and
 * each row ends with what it spent (NEED/WANT bar on one scale), earned and kept; painted by day type, each day is
 * filled with its type's own colour and the row ends with a count column per type. Both endings are 420px wide and one
 * line tall, so switching keeps every row where it was. Years get a header row with their own totals; a row's label
 * opens it as the regular calendar. As tall as its rows: the page scrolls, and the column heads stick to its top.
 */
export default function MonthMatrix({ units, cycle, today, pending, paint, typeOf, dayTypes, onSelectDate, onOpenUnit }: {
  units: PeriodUnitView[]; cycle: boolean; today: string; pending: boolean; paint: CalendarPaint;
  /** day type of a date (the user's mark or the weekday / weekend default) */
  typeOf: (iso: string) => DayType | undefined;
  dayTypes: DayType[];
  onSelectDate: (d: string) => void; onOpenUnit: (key: string) => void;
}): React.ReactElement {
  const byType = paint === 'type';
  const template = TEMPLATE[paint];
  const start = (key: string) => (cycle ? cycleRange(key).start : `${key}-01`);
  const max = Math.max(0, ...units.map(u => u.exp));
  // column numbers: day of month, or for cycles the dates of the longest cycle from pay day on
  const longest = units.reduce<PeriodUnitView | null>((a, u) => (!a || dayDiff(start(u.key), u.dates.at(-1)!) > dayDiff(start(a.key), a.dates.at(-1)!) ? u : a), null);
  const heads = Array.from({ length: COLS }, (_, i) => {
    if (!cycle || !longest) return String(i + 1);
    const d = parseDateStrToObj(start(longest.key));
    d.setDate(d.getDate() + i);
    return String(d.getDate());
  });
  const years = [...new Set(units.map(u => u.key.slice(0, 4)))];

  return (
    <div className="flex-1 bg-surface border border-line">
      <div role="row" className="sticky top-0 z-10 grid items-end gap-x-[2px] h-[34px] px-3 pt-2.5 pb-1.5 bg-surface border-b border-line text-[11px] font-bold text-ink-muted"
        style={{ gridTemplateColumns: template }}>
        <span>{cycle ? 'รอบ' : 'เดือน'}</span>
        {heads.map((h, i) => <span key={i} className="text-center tabular-nums">{h}</span>)}
        {byType ? (
          <div className="pl-4 grid" style={{ gridTemplateColumns: `repeat(${dayTypes.length}, minmax(0, 1fr))` }}>
            {dayTypes.map(t => (
              <span key={t.id} title={t.label} aria-label={t.label} className="flex justify-center">
                <i aria-hidden="true" className="w-3 h-3" style={{ backgroundColor: t.color || undefined }} />
              </span>
            ))}
          </div>
        ) : (
          <>
            <span className="pl-4 text-right">รายจ่าย</span>
            <span className="text-right">รายรับ</span>
            <span className="text-right">คงเหลือ</span>
          </>
        )}
      </div>

      {years.map(year => {
        const inYear = units.filter(u => u.key.startsWith(year));
        const sum = (f: (u: PeriodUnitView) => number) => inYear.reduce((s, u) => s + f(u), 0);
        return (
          <section key={year} data-year={year} className="px-3 pb-2">
            <div className="grid items-center gap-x-[2px] h-[44px] pt-3 pb-1.5" style={{ gridTemplateColumns: template }}>
              <h3 className="text-[13px] font-black text-ink-display tabular-nums" style={{ gridColumn: `1 / span ${COLS + 1}` }}>
                {year} <span className="ml-1 text-[11px] font-bold text-ink-muted">{inYear.length} {cycle ? 'รอบ' : 'เดือน'}</span>
              </h3>
              {byType
                ? <TypeColumns types={dayTypes} rows={sumDayTypes(inYear)} strong />
                : <Totals exp={sum(u => u.exp)} need={sum(u => u.need)} want={sum(u => u.want)} inc={sum(u => u.inc)} max={0} pending={pending} strong />}
            </div>
            {inYear.map(unit => {
              const s = start(unit.key);
              const cells: (string | null)[] = Array(COLS).fill(null);
              for (const iso of unit.dates) {
                const i = dayDiff(s, iso);
                if (i >= 0 && i < COLS) cells[i] = iso;
              }
              return (
                <div key={unit.key} data-unit={unit.key} className="grid items-center gap-x-[2px] h-8"
                  style={{ gridTemplateColumns: template }}>
                  <button
                    type="button"
                    onClick={() => onOpenUnit(unit.key)}
                    title={cycle ? `${cycleRangeLabel(unit.key)} · เปิดดูทั้งรอบ` : 'เปิดดูทั้งเดือน'}
                    className="h-full text-left text-[12px] font-bold text-ink-soft hover:text-ink-display cursor-pointer"
                  >
                    {THAI_MONTHS_SHORT[Number(unit.key.slice(5, 7)) - 1]}
                  </button>
                  {cells.map((iso, i) => {
                    if (!iso) return <span key={i} />;
                    const exp = pending ? 0 : unit.expOn[iso] ?? 0;
                    const level = getCalendarHeatLevel(exp);
                    const dow = parseDateStrToObj(iso).getDay();
                    const empty = dow === 0 || dow === 6 ? 'bg-surface-elevated' : 'bg-canvas';
                    const type = typeOf(iso);
                    const color = type?.color || undefined;
                    const fill = byType ? (color ? '' : empty) : (level ? MATRIX_HEAT[level] : empty);
                    const said = byType ? (type?.label ?? 'ไม่ระบุ') : `ใช้ ${formatBaht(exp)}`;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => onSelectDate(iso)}
                        title={`${formatThaiDayMonth(iso)} · ${byType ? said : formatBaht(exp)}`}
                        aria-label={`${formatThaiDayMonth(iso)} ${said}`}
                        className={`${CELL_BASE} ${fill} ${iso > today ? 'opacity-40' : ''} ${
                          iso === today ? 'shadow-[inset_0_0_0_2px_rgb(var(--ink-display)),inset_0_0_0_3px_rgb(var(--canvas))]' : ''}`}
                        style={byType && color ? { backgroundColor: color } : undefined}
                      >
                        {!byType && color && <i aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px]" style={{ backgroundColor: color }} />}
                      </button>
                    );
                  })}
                  {byType
                    ? <TypeColumns types={dayTypes} rows={unit.dayTypes} />
                    : <Totals exp={unit.exp} need={unit.need} want={unit.want} inc={unit.inc} max={max} pending={pending} />}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
