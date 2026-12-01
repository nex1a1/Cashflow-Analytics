import React, { useState } from 'react';
import { CalendarRange, AlertTriangle, Wallet, CalendarDays } from 'lucide-react';
import { CALENDAR_HEAT_CHIP, CALENDAR_HEAT_STEPS, getCalendarHeatLevel } from '../utils/calendarHeat';
import MonthMatrix, { CalendarPaint, MATRIX_HEAT, textOn, TypeCounts } from './MonthMatrix';
import { DAY_OF_WEEK_LABELS } from '../utils/calendarPeriodHelpers';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { multiGridLayout, MultiGridMode, PeriodUnitView } from '../utils/periodUnits';
import { formatBaht, formatBahtShort, formatThaiDayMonth, THAI_MONTHS_SHORT } from '../../../utils/formatters';
import { parseDateStrToObj } from '../../../utils/dateHelpers';
import { cycleLabel, cycleRangeLabel } from '../../../utils/payCycle';
import { ALLOCATION_COLORS, readable } from '@/constants/theme';
import useToday from '@/hooks/useToday';
import type { DayType } from '../../../types';

export interface MultiPeriodGridProps {
  units: PeriodUnitView[];
  cycle: boolean;
  dayTypeConfig: DayType[];
  onSelectDate: (dateStr: string) => void;
  /** opens one unit as the regular (editable) calendar */
  onOpenUnit: (key: string) => void;
  hiddenCount: number;
  showAllCategories: () => void;
  rowsPending?: boolean;
  /** the months of the period aren't known yet (rows still loading): a placeholder instead of the grid */
  loading?: boolean;
}

const WEEK_CELLS = 42; // six weeks for every unit, so cards in a row line up

/**
 * Height of the single-month view for a 5-week month (CalendarBlock: header 62 + weekday row 38 + 5 × CELL_MIN_H
 * normal 166 + footer 51, plus gaps), measured. The multi view takes the same height, so switching between one month
 * and several doesn't move the page.
 */
export const MONTH_VIEW_H = 1015;

/** 2–3 units: fixed day rows and a summary under them; 4–12: the rows share the card's height */
const AMOUNT_CELL_H = 'h-[58px]';

const round = (v: number) => formatBahtShort(Math.round(v));

function unitTitle(key: string, cycle: boolean): string {
  return cycle ? cycleLabel(key) : `${THAI_MONTHS_SHORT[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
}

const Pending = ({ w = 'w-14' }: { w?: string }) => <span className={`h-3 ${w} bg-surface-elevated animate-pulse`} aria-hidden="true" />;

/** Card cells: day number, the spend as the single calendar's heat chip, and the day type as a bar along the bottom. */
function DayGrid({ unit, mode, paint, today, pending, typeOf, onSelectDate }: {
  unit: PeriodUnitView; mode: Exclude<MultiGridMode, 'dot'>; paint: CalendarPaint; today: string; pending: boolean;
  typeOf: (iso: string) => DayType | undefined; onSelectDate: (d: string) => void;
}) {
  const byType = paint === 'type';
  const lead = parseDateStrToObj(unit.dates[0]).getDay();
  const tail = Math.max(0, WEEK_CELLS - lead - unit.dates.length);
  const cellH = mode === 'amount' ? AMOUNT_CELL_H : 'min-h-0';
  const rows = mode === 'amount' ? '' : 'flex-1 min-h-0 grid-rows-[auto_repeat(6,minmax(0,1fr))]';
  const blank = (k: string) => <div key={k} className={`${cellH} bg-surface`} />;
  return (
    <div className={`grid grid-cols-7 gap-px bg-line border-y border-line ${rows}`}>
      {DAY_OF_WEEK_LABELS.map((label, i) => (
        <span key={label} className={`bg-surface py-1 text-center text-[11px] ${i === 0 || i === 6 ? 'text-weekend font-black' : 'text-ink-muted font-bold'}`}>{label}</span>
      ))}
      {Array.from({ length: lead }, (_, i) => blank(`l${i}`))}
      {unit.dates.map(iso => {
        const exp = pending ? 0 : unit.expOn[iso] ?? 0;
        // painted by day type the heat is off: the cell is filled with the type's own colour instead
        const level = byType ? 0 : getCalendarHeatLevel(exp);
        const isToday = iso === today;
        const type = typeOf(iso);
        const color = type?.color || undefined;
        const said = byType ? type?.label ?? 'ไม่ระบุ' : `ใช้ ${formatBaht(exp)}`;
        const filled = byType && !!color;
        return (
          <button
            key={iso}
            type="button"
            onClick={() => onSelectDate(iso)}
            title={`${formatThaiDayMonth(iso)} · ${byType ? said : formatBaht(exp)}`}
            aria-label={`${formatThaiDayMonth(iso)} ${said}`}
            className={`${cellH} relative min-w-0 flex flex-col justify-between overflow-x-clip p-1 pb-[5px] text-left cursor-pointer transition-none ${
              filled ? 'hover:shadow-[inset_0_0_0_1px_rgb(var(--ink-display))]'
                : mode === 'number' && level >= 2 ? CALENDAR_HEAT_CHIP[level] : 'bg-canvas hover:bg-surface-hover'
            } ${isToday ? 'shadow-[inset_0_0_0_2px_rgb(var(--ink-display)),inset_0_0_0_3px_rgb(var(--canvas))]' : ''}`}
            style={filled ? { backgroundColor: color, color: textOn(color!) } : undefined}
          >
            <span className={`text-[11px] font-bold tabular-nums leading-none ${
              filled || (mode === 'number' && level >= 2) ? '' : isToday ? 'text-ink-display' : 'text-ink-soft'}`}>
              {Number(iso.slice(8, 10))}
            </span>
            {mode === 'amount' && !byType && exp > 0 && (
              <span className={`self-end max-w-full px-1 rounded-pill font-mono text-[11px] leading-[15px] tabular-nums tracking-tight overflow-x-clip ${CALENDAR_HEAT_CHIP[level]}`}>
                {round(exp)}
              </span>
            )}
            {!byType && color && <i aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[3px]" style={{ backgroundColor: color }} />}
          </button>
        );
      })}
      {Array.from({ length: tail }, (_, i) => blank(`t${i}`))}
    </div>
  );
}

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h4 className="text-[11px] font-bold text-ink-muted">{children}</h4>
);

/** Under the grid of a 2–3 unit card: the numbers to compare side by side across cards. */
function UnitSummary({ unit, pending, onSelectDate }: { unit: PeriodUnitView; pending: boolean; onSelectDate: (d: string) => void }) {
  const spent = unit.need + unit.want;
  const needPct = spent > 0 ? (unit.need / spent) * 100 : 0;
  const net = unit.inc - unit.exp;
  const amount = (v: React.ReactNode, cls = 'text-ink-display') => pending
    ? <Pending />
    : <span className={`shrink-0 font-mono text-[12px] font-bold tabular-nums tracking-tight ${cls}`}>{v}</span>;

  return (
    <div className="flex-1 min-h-0 overflow-hidden flex flex-col gap-3.5 px-3 py-3">
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold">
          <span style={{ color: ALLOCATION_COLORS.need }}>NEED {pending ? '' : round(unit.need)}</span>
          <span style={{ color: ALLOCATION_COLORS.want }}>WANT {pending ? '' : round(unit.want)}</span>
        </div>
        <div className="flex h-1.5 bg-surface-elevated overflow-hidden" aria-hidden="true">
          {spent > 0 && <div style={{ width: `${needPct}%`, backgroundColor: ALLOCATION_COLORS.need }} />}
          {spent > 0 && <div className="flex-1" style={{ backgroundColor: ALLOCATION_COLORS.want }} />}
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] text-ink-muted">
          <span>รายรับ {amount(round(unit.inc), 'text-income')}</span>
          <span>คงเหลือ {amount(round(net), net >= 0 ? 'text-income' : 'text-danger')}</span>
        </div>
      </div>

      {unit.dayTypes.length > 0 && (
        <div className="flex flex-col gap-1">
          <SectionTitle>ชนิดวัน · ใช้เฉลี่ยต่อวัน</SectionTitle>
          <ul className="flex flex-col">
            {unit.dayTypes.map(dt => (
              <li key={dt.id} data-day-type={dt.id} className="flex items-center gap-2 py-[2px]">
                <i aria-hidden="true" className="w-2.5 h-[3px] shrink-0" style={{ backgroundColor: dt.color || undefined }} />
                <span className="flex-1 min-w-0 truncate text-[12px] font-semibold" style={{ color: readable(dt.color) }}>
                  {dt.label} <span className="text-[11px] font-normal text-ink-muted tabular-nums">{dt.days} วัน</span>
                </span>
                {dt.avg === null ? <span className="text-[11px] text-ink-muted">ยังไม่ถึง</span> : amount(round(dt.avg), 'text-ink-soft')}
              </li>
            ))}
          </ul>
        </div>
      )}

      {unit.topCats.length > 0 && (
        <div className="flex flex-col gap-1">
          <SectionTitle>จ่ายมากสุด</SectionTitle>
          <ul className="flex flex-col">
            {unit.topCats.map(c => (
              <li key={c.id} className="flex items-center gap-2 py-[2px]">
                <i aria-hidden="true" className="w-2 h-2 shrink-0" style={{ backgroundColor: c.color }} />
                <span className="flex-1 min-w-0 truncate text-[12px] text-ink-body">{c.name}</span>
                {amount(round(c.amount), 'text-ink-soft')}
              </li>
            ))}
          </ul>
        </div>
      )}

      {unit.peak && !pending && (
        <button
          type="button"
          onClick={() => onSelectDate(unit.peak!.date)}
          className="mt-auto flex items-center justify-between gap-2 pt-2.5 border-t border-line text-left cursor-pointer hover:text-ink-display"
        >
          <span className="text-[11px] text-ink-muted">วันที่ใช้มากสุด · <span className="text-ink-soft font-bold">{formatThaiDayMonth(unit.peak.date)}</span></span>
          <span className="font-mono text-[12px] font-bold tabular-nums text-expense">{round(unit.peak.exp)}</span>
        </button>
      )}
    </div>
  );
}

function UnitCard({ unit, mode, paint, cycle, today, pending, typeOf, onSelectDate, onOpenUnit }: {
  unit: PeriodUnitView; mode: Exclude<MultiGridMode, 'dot'>; paint: CalendarPaint; cycle: boolean; today: string; pending: boolean;
  typeOf: (iso: string) => DayType | undefined;
  onSelectDate: (d: string) => void; onOpenUnit: (key: string) => void;
}) {
  return (
    <section data-unit={unit.key} className="bg-surface border border-line flex flex-col min-w-0 min-h-0">
      <button
        type="button"
        onClick={() => onOpenUnit(unit.key)}
        title={cycle ? `${cycleRangeLabel(unit.key)} · เปิดดูทั้งรอบ` : 'เปิดดูทั้งเดือน'}
        className="shrink-0 flex items-baseline justify-between gap-2 px-3 py-2.5 text-left cursor-pointer hover:bg-surface-hover transition-colors"
      >
        <span className="text-[14px] font-black text-ink-display whitespace-nowrap overflow-x-clip">{unitTitle(unit.key, cycle)}</span>
        {paint === 'type'
          ? <TypeCounts rows={unit.dayTypes} compact={mode === 'number'} />
          : pending
          ? <Pending w="w-20" />
          : <span className="font-mono text-[14px] font-black tabular-nums tracking-tight text-expense">{round(unit.exp)}</span>}
      </button>
      <DayGrid unit={unit} mode={mode} paint={paint} today={today} pending={pending} typeOf={typeOf} onSelectDate={onSelectDate} />
      {mode === 'amount' && <UnitSummary unit={unit} pending={pending} onSelectDate={onSelectDate} />}
    </section>
  );
}

/**
 * Several months or pay cycles at once, as tall as the single-month view. 2–3 units get a fixed-size grid and a
 * summary to compare under it; 4–12 stretch a heat grid into the card; past a year it's one row per month (MonthMatrix).
 * Every grid uses the same fixed ฿/day heat steps and shows each day's type as a bar, or (the เงิน / ชนิดวัน switch)
 * fills each day with its type's colour instead; a card's header opens that unit
 * as the regular calendar.
 */
const MultiPeriodGrid = React.memo(function MultiPeriodGrid({
  units, cycle, dayTypeConfig, onSelectDate, onOpenUnit, hiddenCount, showAllCategories, rowsPending = false, loading = false,
}: MultiPeriodGridProps): React.ReactElement {
  const today = useToday();
  const { cols, mode } = multiGridLayout(units.length);
  const [stepMid, stepHigh, stepPeak] = CALENDAR_HEAT_STEPS.map(s => `฿${s.toLocaleString('en-US')}`);
  const typeById = new Map(dayTypeConfig.map(dt => [dt.id, dt]));
  const typeOn = units[0]?.typeOn ?? {};
  const typeOf = (iso: string) => typeById.get(typeOn[iso]);
  const [paint, setPaint] = useState<CalendarPaint>(() => {
    try { return localStorage.getItem(STORAGE_KEYS.CALENDAR_PAINT) === 'type' ? 'type' : 'spend'; } catch { return 'spend'; }
  });
  const choosePaint = (next: CalendarPaint) => {
    setPaint(next);
    try { localStorage.setItem(STORAGE_KEYS.CALENDAR_PAINT, next); } catch { /* not saved: fine */ }
  };
  const byType = paint === 'type';

  return (
    <div className="flex flex-col gap-3.5 w-full min-w-0" style={{ height: MONTH_VIEW_H }}>
      <div className="shrink-0 bg-surface border border-line px-4 py-3 flex items-center gap-3 whitespace-nowrap">
        <h2 className="shrink-0 text-xl font-black flex items-center gap-2 tracking-wide text-ink-display">
          <CalendarRange className="w-6 h-6 text-accent-ink" />
          <span>{loading ? 'กำลังโหลด…' : `${units.length} ${cycle ? 'รอบ' : 'เดือน'}`}</span>
        </h2>
        <div role="radiogroup" aria-label="ระบายสีวันตาม" className="shrink-0 flex items-center rounded-pill bg-surface-elevated p-0.5 text-[11px] font-bold">
          {([['spend', 'เงิน', Wallet], ['type', 'ชนิดวัน', CalendarDays]] as const).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={paint === id}
              onClick={() => choosePaint(id)}
              title={id === 'spend' ? 'ระบายสีวันตามยอดใช้จ่าย' : 'ระบายสีวันตามชนิดวัน (วันหยุด วันลา)'}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-pill cursor-pointer transition-colors ${
                paint === id ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink-display'}`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
        {hiddenCount > 0 && (
          <button
            type="button"
            onClick={showAllCategories}
            title="แสดงหมวดหมู่ทั้งหมด"
            className="shrink-0 flex items-center gap-1 px-2 py-0.5 text-[11px] font-black rounded-pill border border-warn/40 bg-warn/10 text-warn hover:bg-warn/20 transition-colors cursor-pointer"
          >
            <AlertTriangle className="w-3 h-3" />
            <span>ซ่อน {hiddenCount} หมวด</span>
            <span className="underline">แสดง</span>
          </button>
        )}
        <div className="ml-auto min-w-0 flex items-center gap-3 text-[11px] text-ink-muted">
          {/* 2–3 units list the day types in each card's summary; smaller cards and the month rows need the key up here */}
          {(mode !== 'amount' || byType) && (
            <ul className="min-w-0 flex items-center gap-2 overflow-x-clip" aria-label="ชนิดวัน">
              {dayTypeConfig.map(dt => (
                <li key={dt.id} className="flex items-center gap-1">
                  <i aria-hidden="true" className={byType ? 'w-2.5 h-2.5' : 'w-2.5 h-[3px]'} style={{ backgroundColor: dt.color || undefined }} />
                  <span style={{ color: readable(dt.color) }}>{dt.label}</span>
                </li>
              ))}
            </ul>
          )}
          {byType ? null : mode === 'dot' ? (
            <ul className="shrink-0 flex items-center gap-2" aria-label="ระดับการใช้จ่ายต่อวัน">
              {(['ปกติ', 'กลาง', 'สูง', 'พีค'] as const).map((label, i) => (
                <li key={label} title={i === 0 ? `ต่ำกว่า ${stepMid}` : `${[stepMid, stepHigh, stepPeak][i - 1]} ขึ้นไป`} className="flex items-center gap-1">
                  <i aria-hidden="true" className={`w-3 h-3 ${MATRIX_HEAT[i + 1]}`} />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          ) : (
          <div className="flex items-center gap-1" aria-label="ระดับการใช้จ่ายต่อวัน">
            <span title={`ต่ำกว่า ${stepMid}`} className="px-1.5 py-0.5 rounded-pill bg-surface-elevated text-ink-soft">ปกติ</span>
            <span title={`${stepMid} ขึ้นไป`} className={`px-1.5 py-0.5 rounded-pill ${CALENDAR_HEAT_CHIP[2]}`}>กลาง</span>
            <span title={`${stepHigh} ขึ้นไป`} className={`px-1.5 py-0.5 rounded-pill ${CALENDAR_HEAT_CHIP[3]}`}>สูง</span>
            <span title={`${stepPeak} ขึ้นไป`} className={`px-1.5 py-0.5 rounded-pill font-black ${CALENDAR_HEAT_CHIP[4]}`}>พีค</span>
          </div>
          )}
        </div>
      </div>

      {loading ? (
        // ALL / a year / a range: which months it has depends on rows still on their way, so draw nothing to jump from
        <div className="flex-1 min-h-0 bg-surface border border-line p-4 flex flex-col gap-2" aria-busy="true">
          {Array.from({ length: 12 }, (_, i) => <div key={i} className="h-6 bg-surface-elevated animate-pulse" />)}
        </div>
      ) : mode === 'dot' ? (
        <MonthMatrix units={units} cycle={cycle} today={today} pending={rowsPending} paint={paint} typeOf={typeOf} dayTypes={dayTypeConfig} onSelectDate={onSelectDate} onOpenUnit={onOpenUnit} />
      ) : (
        <div
          className="flex-1 min-h-0 grid gap-3.5"
          style={{
            gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${Math.ceil(units.length / cols)}, minmax(0, 1fr))`,
          }}
        >
          {units.map(unit => (
            <UnitCard key={unit.key} unit={unit} mode={mode} paint={paint} cycle={cycle} today={today} pending={rowsPending}
              typeOf={typeOf} onSelectDate={onSelectDate} onOpenUnit={onOpenUnit} />
          ))}
        </div>
      )}
    </div>
  );
});

export default MultiPeriodGrid;
