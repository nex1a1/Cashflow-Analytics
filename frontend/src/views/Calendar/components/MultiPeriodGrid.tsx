import React, { useState } from 'react';
import { CalendarRange, AlertTriangle, Wallet, CalendarDays, Grip, LayoutGrid, Rows3, type LucideIcon } from 'lucide-react';
import { CALENDAR_HEAT_CHIP, CALENDAR_HEAT_LABELS, getCalendarHeatLevel } from '@/utils/calendarHeat';
import MonthMatrix, { CalendarPaint, MATRIX_HEAT, textOn, TypeCounts } from './MonthMatrix';
import type { HeavyDay } from '../utils/stripInsights';
import YearStrip from './YearStrip';
import { DAY_OF_WEEK_LABELS } from '@/utils/dayTypes';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { multiGridLayout, MultiGridMode, PeriodUnitView } from '../utils/periodUnits';
import { formatBaht, formatBahtShort, formatThaiDayMonth, THAI_MONTHS_SHORT } from '../../../utils/formatters';
import { parseDateStrToObj } from '../../../utils/dateHelpers';
import { cycleLabel, cycleRangeLabel } from '../../../utils/payCycle';
import { ALLOCATION_COLORS, readable } from '@/constants/theme';
import useToday from '@/hooks/useToday';
import type { DayType } from '../../../types';

export interface MultiPeriodGridProps {
  /** the strip's list of the most expensive days */
  heavyDays: HeavyDay[];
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
 * Height of the single-month view for a 5-week month (CalendarBlock: top bar 42 + weekday row 38 + 5 × CELL_MIN_H
 * normal 154, plus gaps), measured. The multi view takes the same height, so switching between one month
 * and several doesn't move the page.
 */
export const MONTH_VIEW_H = 870;

/** 2–3 units: fixed day rows and a summary under them; 4–12: the rows share the card's height */
const AMOUNT_CELL_H = 'h-[48px]';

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
        // still to come: an amount reads muted with no heat; a colour-only cell fades, like the month rows (MonthMatrix)
        const future = iso > today;
        const level = byType || (future && mode === 'amount') ? 0 : getCalendarHeatLevel(exp);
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
            title={`${formatThaiDayMonth(iso)} · ${byType ? said : `${future ? 'แผน ' : ''}${formatBaht(exp)}`}`}
            aria-label={`${formatThaiDayMonth(iso)} ${said}`}
            className={`${cellH} relative min-w-0 flex flex-col justify-between overflow-x-clip p-1 pb-[5px] text-left cursor-pointer transition-none ${
              filled ? 'hover:shadow-[inset_0_0_0_1px_rgb(var(--ink-display))]'
                : mode === 'number' && level >= 2 ? CALENDAR_HEAT_CHIP[level] : 'bg-canvas hover:bg-surface-hover'
            } ${isToday ? 'shadow-[inset_0_0_0_2px_rgb(var(--ink-display)),inset_0_0_0_3px_rgb(var(--canvas))]' : ''} ${future && (byType || mode === 'number') ? 'opacity-40' : ''}`}
            style={filled ? { backgroundColor: color, color: textOn(color!) } : undefined}
          >
            <span className={`text-[11px] font-bold tabular-nums leading-none ${
              filled || (mode === 'number' && level >= 2) ? '' : isToday ? 'text-ink-display' : 'text-ink-soft'}`}>
              {Number(iso.slice(8, 10))}
            </span>
            {mode === 'amount' && !byType && exp > 0 && (
              <span className={`self-end max-w-full px-1 rounded-pill font-mono text-[11px] leading-[15px] tabular-nums tracking-tight overflow-x-clip ${future ? 'text-ink-muted' : CALENDAR_HEAT_CHIP[level]}`}>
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
    <div className="flex-1 min-h-0 overflow-y-auto quiet-scrollbar flex flex-col gap-3 px-3 py-3">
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

/** Two-way switch in the header bar. */
function PillSwitch<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (next: T) => void;
  options: { id: T; label: string; Icon: LucideIcon; title: string }[];
}) {
  return (
    <div role="radiogroup" aria-label={label} className="shrink-0 flex items-center rounded-pill bg-surface-elevated p-0.5 text-[11px] font-bold">
      {options.map(({ id, label: text, Icon, title }) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          title={title}
          className={`flex items-center gap-1 px-2.5 py-1 rounded-pill cursor-pointer transition-colors ${
            value === id ? 'bg-accent text-on-accent' : 'text-ink-muted hover:text-ink-display'}`}
        >
          <Icon className="w-3.5 h-3.5" />
          <span>{text}</span>
        </button>
      ))}
    </div>
  );
}

/** From this many units a day's amount no longer fits its cell, so the strip is offered beside the cards. */
const STRIP_MIN_UNITS = 4;

/**
 * Several months or pay cycles at once, as tall as the single-month view. 2–3 units get a fixed-size grid and a
 * summary to compare under it; 4–12 stretch a heat grid into the card; past a year it's one row per month (MonthMatrix).
 * Every grid uses the same fixed ฿/day heat steps and shows each day's type as a bar, or (the เงิน / ชนิดวัน switch)
 * fills each day with its type's colour instead; a card's header opens that unit
 * as the regular calendar. From STRIP_MIN_UNITS on, the cards / rows can be swapped for one strip of weeks (YearStrip).
 */
const MultiPeriodGrid = React.memo(function MultiPeriodGrid({
  units, cycle, dayTypeConfig, onSelectDate, onOpenUnit, heavyDays, hiddenCount, showAllCategories, rowsPending = false, loading = false,
}: MultiPeriodGridProps): React.ReactElement {
  const today = useToday();
  const { cols, mode } = multiGridLayout(units.length);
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
  const [layout, setLayout] = useState<'cards' | 'strip'>(() => {
    try { return localStorage.getItem(STORAGE_KEYS.CALENDAR_LAYOUT) === 'strip' ? 'strip' : 'cards'; } catch { return 'cards'; }
  });
  const chooseLayout = (next: 'cards' | 'strip') => {
    setLayout(next);
    try { localStorage.setItem(STORAGE_KEYS.CALENDAR_LAYOUT, next); } catch { /* not saved: fine */ }
  };
  const canStrip = units.length >= STRIP_MIN_UNITS;
  const isStrip = canStrip && layout === 'strip';
  // one row per month: as long as it needs to be, every other view keeps the shared height
  const isTable = mode === 'dot' && !isStrip && !loading;
  const dayTypeKey = (
    <ul className="min-w-0 flex items-center gap-2 overflow-x-clip" aria-label="ชนิดวัน">
      {dayTypeConfig.map(dt => (
        <li key={dt.id} className="flex items-center gap-1">
          <i aria-hidden="true" className={byType ? 'w-2.5 h-2.5' : 'w-2.5 h-[3px]'} style={{ backgroundColor: dt.color || undefined }} />
          <span style={{ color: readable(dt.color) }}>{dt.label}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="flex flex-col gap-3.5 w-full min-w-0" style={isTable ? { minHeight: MONTH_VIEW_H } : { height: MONTH_VIEW_H }}>
      <div className="shrink-0 bg-surface border border-line">
      <div className="px-4 h-[42px] flex items-center gap-3 whitespace-nowrap">
        <h2 className="shrink-0 text-base font-black flex items-center gap-2 text-ink-display">
          <CalendarRange className="w-5 h-5 text-accent-ink" />
          <span>{loading ? 'กำลังโหลด…' : `${units.length} ${cycle ? 'รอบ' : 'เดือน'}`}</span>
        </h2>
        {canStrip && (
          <PillSwitch
            label="มุมมอง"
            value={isStrip ? 'strip' : 'cards'}
            onChange={chooseLayout}
            options={[
              mode === 'dot'
                ? { id: 'cards', label: 'ตาราง', Icon: Rows3, title: 'แถวละเดือน' }
                : { id: 'cards', label: 'การ์ด', Icon: LayoutGrid, title: 'การ์ดละเดือน' },
              { id: 'strip', label: 'แถบ', Icon: Grip, title: 'ทุกวันต่อกันเป็นแถบเดียว คอลัมน์ละสัปดาห์' },
            ]}
          />
        )}
        <PillSwitch
          label="ระบายสีวันตาม"
          value={paint}
          onChange={choosePaint}
          options={[
            { id: 'spend', label: 'เงิน', Icon: Wallet, title: 'ระบายสีวันตามยอดใช้จ่าย' },
            { id: 'type', label: 'ชนิดวัน', Icon: CalendarDays, title: 'ระบายสีวันตามชนิดวัน (วันหยุด วันลา)' },
          ]}
        />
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
          {/* 2–3 units list the day types in each card's summary, so only the filled days need the key up here */}
          {!canStrip && byType && dayTypeKey}
          {byType ? null : mode === 'dot' || isStrip ? (
            <ul className="shrink-0 flex items-center gap-2" aria-label="ระดับการใช้จ่ายต่อวัน">
              {CALENDAR_HEAT_LABELS.map((label, i) => (
                <li key={label} className="flex items-center gap-1 tabular-nums">
                  <i aria-hidden="true" className={`w-3 h-3 ${MATRIX_HEAT[i + 1]}`} />
                  <span>{label}</span>
                </li>
              ))}
            </ul>
          ) : (
            <ul className="shrink-0 flex items-center gap-1" aria-label="ระดับการใช้จ่ายต่อวัน">
              {CALENDAR_HEAT_LABELS.map((label, i) => (
                <li key={label} className={`px-1.5 py-0.5 rounded-pill tabular-nums ${i === 0 ? 'bg-surface-elevated text-ink-soft' : CALENDAR_HEAT_CHIP[i + 1]}`}>{label}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {/* beside two switches and the ฿ steps the key would be cut off, so it gets its own line (the strip names the types in its column heads) */}
      {canStrip && !isStrip && <div className="px-4 pb-2 text-[11px] whitespace-nowrap">{dayTypeKey}</div>}
      </div>

      {loading ? (
        // ALL / a year / a range: which months it has depends on rows still on their way, so draw nothing to jump from
        <div className="flex-1 min-h-0 bg-surface border border-line p-4 flex flex-col gap-2" aria-busy="true">
          {Array.from({ length: 12 }, (_, i) => <div key={i} className="h-6 bg-surface-elevated animate-pulse" />)}
        </div>
      ) : isStrip ? (
        <YearStrip units={units} heavyDays={heavyDays} cycle={cycle} today={today} pending={rowsPending} paint={paint} typeOf={typeOf} dayTypes={dayTypeConfig} onSelectDate={onSelectDate} onOpenUnit={onOpenUnit} />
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
