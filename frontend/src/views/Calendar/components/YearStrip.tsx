import React, { useState } from 'react';
import { getCalendarHeatLevel } from '@/utils/calendarHeat';
import { MATRIX_HEAT, Totals, TypeColumns, sumDayTypes, round, type CalendarPaint } from './MonthMatrix';
import StripInsights from './StripInsights';
import { spendByLevel, typicalByWeekday, type HeavyDay } from '../utils/stripInsights';
import { stripBlocks, stripWeeks } from '../utils/yearStrip';
import type { PeriodUnitView } from '../utils/periodUnits';
import { formatBaht, formatThaiDayMonth, THAI_MONTHS_SHORT } from '../../../utils/formatters';
import { cycleRangeLabel } from '../../../utils/payCycle';
import { DAY_OF_WEEK_LABELS } from '@/utils/dayTypes';
import { readable } from '@/constants/theme';
import type { DayType } from '../../../types';

/** name · expense (bar + amount) · income · leftover, or name · one count column per day type */
const TEMPLATE = {
  spend: '72px minmax(0, 1fr) 120px 120px',
  type: '72px minmax(0, 1fr)',
};
const RAIL = 28;
const CELL_MAX = 34;
/** several years stacked: small enough for three of them, with the summary, in the fixed panel height */
const CELL_MAX_YEARS = 14;
/** month rows stretch up to this to fill a short period's panel */
const ROW_MAX = 44;
const GAP = 3;
/** the usual spend per weekday, right of the strip in the money view */
const WEEKDAY_W = 104;

const unitName = (key: string) => `${THAI_MONTHS_SHORT[Number(key.slice(5, 7)) - 1]} ${key.slice(2, 4)}`;

/**
 * The period as a GitHub-style strip: one column per week, one row per weekday, painted by the calendar's fixed ฿/day
 * steps or by day type. Up to a year it is one strip with each month's totals under it; past a year, one strip per year
 * with the year's totals (the month rows are what the table view is for). The money view adds what each weekday
 * usually costs beside the strip, and StripInsights below.
 */
export default function YearStrip({ units, heavyDays, cycle, today, pending, paint, typeOf, dayTypes, onSelectDate, onOpenUnit }: {
  units: PeriodUnitView[]; heavyDays: HeavyDay[]; cycle: boolean; today: string; pending: boolean; paint: CalendarPaint;
  typeOf: (iso: string) => DayType | undefined;
  dayTypes: DayType[];
  onSelectDate: (d: string) => void; onOpenUnit: (key: string) => void;
}): React.ReactElement {
  const byType = paint === 'type';
  const template = TEMPLATE[paint];
  const blocks = stripBlocks(units).map(b => ({
    ...b, weeks: stripWeeks(b.units),
    typical: byType || pending ? null : typicalByWeekday(b.units.flatMap(u => u.dates), today, units[0].expOn),
  }));
  // one bar scale for every year, like the cells
  const maxTypical = Math.max(0, ...blocks.flatMap(b => b.typical ?? []).map(v => v ?? 0));
  // one cell size for every year, so the strips compare
  const cols = Math.max(...blocks.map(b => b.weeks.length));
  const max = Math.max(0, ...units.map(u => u.exp));
  const openTitle = (key: string) => (cycle ? `${cycleRangeLabel(key)} · เปิดดูทั้งรอบ` : 'เปิดดูทั้งเดือน');

  // hundreds of day buttons: Tab stops at one (the last focused, else today, else the last day), arrows move from there
  const days = units.flatMap(u => u.dates);
  const [roving, setRoving] = useState('');
  const tabStop = [roving, today].find(d => days.includes(d)) ?? days[days.length - 1];
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const from = days.indexOf((e.target as HTMLElement).dataset.date ?? '');
    if (from < 0) return;
    const to = { ArrowUp: from - 1, ArrowDown: from + 1, ArrowLeft: from - 7, ArrowRight: from + 7, Home: 0, End: days.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    const next = days[Math.max(0, Math.min(days.length - 1, to))];
    e.currentTarget.querySelector<HTMLElement>(`[data-date="${next}"]`)?.focus();
  };

  const totals = (list: PeriodUnitView[], strong: boolean) => {
    const sum = (f: (u: PeriodUnitView) => number) => list.reduce((s, u) => s + f(u), 0);
    return byType
      ? <TypeColumns types={dayTypes} rows={sumDayTypes(list)} strong={strong} />
      : <Totals exp={sum(u => u.exp)} need={sum(u => u.need)} want={sum(u => u.want)} inc={sum(u => u.inc)} max={strong ? 0 : max} pending={pending} strong={strong} />;
  };

  const heads = (
    <div className="grid items-end pt-2 pb-1.5 border-b border-line text-[11px] font-bold text-ink-muted" style={{ gridTemplateColumns: template }}>
      <span>{blocks.length > 1 ? 'ปี' : cycle ? 'รอบ' : 'เดือน'}</span>
      {byType ? (
        <div className="pl-4 grid" style={{ gridTemplateColumns: `repeat(${dayTypes.length}, minmax(0, 1fr))` }}>
          {dayTypes.map(t => (
            <span key={t.id} title={t.label} className="flex flex-col items-center gap-1 min-w-0">
              <i aria-hidden="true" className="w-3 h-3" style={{ backgroundColor: t.color || undefined }} />
              <span className="max-w-full overflow-x-clip text-ellipsis whitespace-nowrap" style={{ color: readable(t.color) }}>{t.label}</span>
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
  );

  return (
    <div data-year-strip className="flex-1 min-h-0 overflow-y-auto quiet-scrollbar flex flex-col bg-surface border border-line px-4 pb-3">
      {blocks.length > 1 && heads}
      <div
        role="group"
        aria-label="วันในช่วงที่เลือก ใช้ปุ่มลูกศรเลื่อนวัน"
        onKeyDown={onKeyDown}
        onFocus={e => { const d = (e.target as HTMLElement).dataset.date; if (d) setRoving(d); }}
      >
        {blocks.map(({ year, units: inBlock, weeks, typical }) => (
          <section key={year ?? 'all'} data-strip-block={year ?? 'all'} className={year ? 'pt-2 pb-1' : 'pt-3 pb-2'}>
            {year && (
              <div className="grid items-center h-7" style={{ gridTemplateColumns: template }}>
                <h3 className="text-[13px] font-black text-ink-display tabular-nums">{year}</h3>
                {totals(inBlock, true)}
              </div>
            )}
            <div
              className={`grid ${year ? '' : 'justify-center'}`}
              style={{
                gap: GAP,
                gridTemplateColumns: `${RAIL}px repeat(${cols}, minmax(0, ${year ? CELL_MAX_YEARS : CELL_MAX}px))${byType ? '' : ` ${WEEKDAY_W}px`}`,
                gridTemplateRows: 'auto repeat(7, auto)',
                gridAutoFlow: 'column',
              }}
            >
              <span />
              {DAY_OF_WEEK_LABELS.map((label, i) => (
                <span key={label} className={`self-center text-[11px] leading-none ${i === 0 || i === 6 ? 'text-weekend font-black' : 'text-ink-muted font-bold'}`}>{label}</span>
              ))}
              {weeks.map((week, w) => (
                <React.Fragment key={w}>
                  <span className="relative h-5">
                    {week.startsUnit && (
                      <button
                        type="button"
                        onClick={() => onOpenUnit(week.startsUnit!)}
                        title={openTitle(week.startsUnit)}
                        className="absolute left-0 top-0 whitespace-nowrap text-[11px] font-bold text-ink-muted hover:text-ink-display cursor-pointer"
                      >
                        {unitName(week.startsUnit)}
                      </button>
                    )}
                  </span>
                  {week.days.map((iso, i) => {
                    if (!iso) return <span key={i} />;
                    const exp = pending ? 0 : units[0].expOn[iso] ?? 0;
                    const level = getCalendarHeatLevel(exp);
                    const type = typeOf(iso);
                    const color = byType ? type?.color || undefined : undefined;
                    const fill = color ? '' : !byType && level ? MATRIX_HEAT[level] : 'bg-canvas';
                    const said = byType ? type?.label ?? 'ไม่ระบุ' : `ใช้ ${formatBaht(exp)}`;
                    const ring = iso === today
                      ? 'shadow-[inset_0_0_0_2px_rgb(var(--ink-display)),inset_0_0_0_3px_rgb(var(--canvas))]'
                      : fill === 'bg-canvas' ? 'shadow-[inset_0_0_0_1px_rgb(var(--line))]' : '';
                    return (
                      <button
                        key={iso}
                        type="button"
                        data-date={iso}
                        tabIndex={iso === tabStop ? 0 : -1}
                        onClick={() => onSelectDate(iso)}
                        title={`${formatThaiDayMonth(iso)} · ${said}`}
                        aria-label={`${formatThaiDayMonth(iso)} ${said}`}
                        className={`aspect-square min-w-0 cursor-pointer transition-none hover:shadow-[inset_0_0_0_1px_rgb(var(--ink-display))] focus-visible:outline-2 focus-visible:outline-accent-ink ${fill} ${ring} ${iso > today ? 'opacity-40' : ''}`}
                        style={color ? { backgroundColor: color } : undefined}
                      />
                    );
                  })}
                </React.Fragment>
              ))}
              {typical?.some(v => v !== null) && (
                <>
                  <span className="pl-3 text-[11px] font-bold text-ink-muted whitespace-nowrap text-right" style={{ gridColumn: cols + 2, gridRow: 1 }}
                    title="ค่ากลางของรายจ่ายต่อวัน นับถึงวันนี้ วันจ่ายค่าหอหรือซื้อของใหญ่จึงไม่ดึงให้สูงเกินจริง">ปกติใช้/วัน</span>
                  {typical.map((v, i) => (
                    <span key={i} data-weekday={i} className="pl-3 flex items-center gap-2 min-w-0" style={{ gridColumn: cols + 2, gridRow: i + 2 }}>
                      <span aria-hidden="true" className="flex-1 h-1.5">
                        <i className="block h-full bg-ink-muted" style={{ width: `${maxTypical > 0 ? ((v ?? 0) / maxTypical) * 100 : 0}%` }} />
                      </span>
                      <span className="shrink-0 font-mono text-[11px] leading-none font-bold tabular-nums text-ink-soft">{v === null ? '–' : round(v)}</span>
                    </span>
                  ))}
                </>
              )}
            </div>
          </section>
        ))}
      </div>

      {blocks.length === 1 && (
        <div className="mt-1 grow flex flex-col" style={{ maxHeight: units.length * ROW_MAX + 90 }}>
          {heads}
          {units.map(unit => (
            <div key={unit.key} data-unit={unit.key} className="grid items-center flex-1 min-h-[26px]" style={{ gridTemplateColumns: template }}>
              <button
                type="button"
                onClick={() => onOpenUnit(unit.key)}
                title={openTitle(unit.key)}
                className="h-full text-left text-[12px] font-bold text-ink-soft hover:text-ink-display cursor-pointer"
              >
                {unitName(unit.key)}
              </button>
              {totals([unit], false)}
            </div>
          ))}
          <div data-unit="total" className="grid items-center shrink-0 h-8 border-t border-line" style={{ gridTemplateColumns: template }}>
            <span className="text-[12px] font-black text-ink-display">รวม</span>
            {totals(units, true)}
          </div>
        </div>
      )}

      {!byType && (
        <StripInsights
          levels={spendByLevel(days, today, units[0].expOn)}
          heavyDays={heavyDays}
          showYear={days[0].slice(0, 4) !== days[days.length - 1].slice(0, 4)}
          pending={pending}
          onSelectDate={onSelectDate}
        />
      )}
    </div>
  );
}
