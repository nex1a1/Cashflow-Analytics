import React, { memo, useLayoutEffect, useRef, useState } from 'react';
import { PlusCircle, Banknote, X } from 'lucide-react';
import { useMenu } from '@/hooks/useMenu';
import { PAY_DAY, PAY_DAY_START } from '@/utils/payCycle';
import { formatMoney, formatAmount, formatBaht, formatBahtShort } from '../../../utils/formatters';
import { DayType, TransactionDisplay } from '../../../types';
import DayTypeSelect from '@/components/shared/DayTypeSelect';
import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { DEFAULT_NOTE_ICON } from '@/constants/categoryIcons';
import { CALENDAR_HEAT_CHIP, CALENDAR_HEAT_COLORS, getCalendarHeatLevel } from '../utils/calendarHeat';

import { tc } from '@/constants/theme';

/** ชื่อรายการในช่องแคบ: ตัดวงเล็บ (รุ่น/รายละเอียดย่อย) ออกให้เหลือชื่อหลัก — ชื่อเต็มยังอยู่ใน title; ถ้าตัดแล้วว่างใช้ชื่อเดิม */
export function shortTxLabel(text: string): string {
  const short = text.replace(/\s*[(\[（][^)\]）]*[)\]）]?/g, ' ').replace(/\s+/g, ' ').trim();
  return short || text;
}

/**
 * Whether `full` fits the box: an invisible probe of the full text is measured against the box's width, again
 * whenever either resizes (the probe changes when the web font finishes loading). Always true when there's no
 * shorter form to fall back to.
 */
function useFits(full: string, short: string) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const box = boxRef.current;
    const probe = probeRef.current;
    if (short === full || !box || !probe || typeof ResizeObserver === 'undefined') return;
    const check = () => setFits(probe.offsetWidth <= box.clientWidth);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(box);
    ro.observe(probe);
    let live = true;
    document.fonts?.ready.then(() => { if (live) check(); });
    return () => { live = false; ro.disconnect(); };
  }, [full, short]);
  return { boxRef, probeRef, fits };
}

/**
 * A row name in a day cell: the full name while it fits, the name without its brackets only when it doesn't
 * ("KATSUYA [ฟอร์จูนทาวน์]" stays whole in a wide cell), then … if even that is too long. An invisible copy of
 * the full name is measured against the room the row gives it (useFits).
 */
function FitLabel({ text: raw, className }: { text: string; className: string }) {
  const text = raw.trim();
  const short = shortTxLabel(text);
  const { boxRef, probeRef, fits } = useFits(text, short);
  return (
    <span ref={boxRef} className={`relative ${className}`}>
      {fits ? text : short}
      {short !== text && (
        <span ref={probeRef} aria-hidden="true" className="absolute left-0 top-0 invisible whitespace-nowrap">{text}</span>
      )}
    </span>
  );
}

/** "+฿25.1k" — the day's income total when the full amount doesn't fit beside the expense total */
const compactBaht = (baht: number): string => (baht >= 1000 ? `฿${(baht / 1000).toFixed(1)}k` : formatBahtShort(baht));

/**
 * The income total on the cell's summary line: the full amount while it fits in the room the expense total
 * leaves, "฿25.1k" when it doesn't (exact amount in title), so the line never wraps.
 */
function FitIncome({ baht }: { baht: number }) {
  const full = `+${formatBahtShort(baht)}`;
  const short = `+${compactBaht(baht)}`;
  const { boxRef, probeRef, fits } = useFits(full, short);
  return (
    <span ref={boxRef} title={fits ? undefined : full} className="relative min-w-0 flex-1 text-right overflow-x-clip">
      {fits ? full : short}
      {short !== full && (
        <span ref={probeRef} aria-hidden="true" className="absolute right-0 top-0 invisible whitespace-nowrap">{full}</span>
      )}
    </span>
  );
}

/**
 * Every cell is as tall as a full one (4 rows of items; 3 in a 6-week month), so the calendar keeps its height when
 * categories are hidden or a week is quiet. One item row is 20px (18 + 2 gap): dense = normal − 20.
 */
export const CELL_MIN_H = { normal: 'min-h-[154px]', dense: 'min-h-[134px]' } as const;
export interface CalendarDayCellProps {
  day: number | string;
  data?: {
    exp: number;
    inc: number;
    items: TransactionDisplay[];
    incItems: TransactionDisplay[];
  };
  dateStr: string;
  isToday: boolean;
  /** still to come: its rows are a plan, so they read muted and carry the word แผน, with no heat */
  isFuture?: boolean;
  isWeekend: boolean;
  dayTypeConfig: DayType[];
  dayType: string;
  /** โน้ตประจำวัน (อยู่ข้างเลขวัน) — ไม่มี = ไม่วาดอะไรเลย; noteIcon ว่าง = ไอคอนตั้งต้น */
  note?: string;
  noteIcon?: string;
  handleDayTypeChange: (dateStr: string, value: string) => void;
  onSelectDate: (dateStr: string) => void;
  handleOpenAddModal?: (dateStr?: string, type?: string) => void;
  /** โหมดรอบเงินเดือน: วาดเส้นแบ่งเดือนที่ขอบบน / ซ้ายของช่อง */
  monthEdgeTop?: boolean;
  monthEdgeLeft?: boolean;
  /** bottom rows open the "+N" list upward so the grid's overflow doesn't clip it */
  popUp?: boolean;
  /** คอลัมน์ท้ายสัปดาห์: popover ชิดขอบขวาของช่อง ไม่ให้ล้นออกนอกตารางแล้วโดนตัดยอดเงิน */
  alignRight?: boolean;
  /** the day's rows are still loading: pulse bars instead of an empty body */
  loading?: boolean;
  /** a 6-week month: a shorter cell with one item fewer, the rest under "+N" */
  dense?: boolean;
  /** the grid's one tab stop (arrow keys move it): the other cells' buttons are skipped by Tab */
  tabStop?: boolean;
}

const CalendarDayCell = memo(function CalendarDayCell({
  day, data, dateStr, isToday, isFuture = false, isWeekend,
  dayTypeConfig, dayType, note, noteIcon, handleDayTypeChange, onSelectDate,
  handleOpenAddModal,
  monthEdgeTop = false,
  monthEdgeLeft = false,
  popUp = false,
  alignRight = false,
  loading = false,
  dense = false,
  tabStop = true
}: CalendarDayCellProps): React.ReactElement {
  const list = useMenu();
  const tabIndex = tabStop ? 0 : -1;
  const dayNum = Number(dateStr.slice(8, 10));
  const isPayDay = dayNum === PAY_DAY && dateStr >= PAY_DAY_START;
  const cellData = data || { exp: 0, inc: 0, items: [], incItems: [] };
  // rows fade in only when they replace the skeleton. A cell that mounts with its data shows it as is:
  // the grid's period swap (CalendarBlock) animates the whole month at once, so new cells don't blink alone
  const [fadeRows, setFadeRows] = useState(loading);
  if (loading && !fadeRows) setFadeRows(true);

  // ระดับความแพงของวัน (เกณฑ์ ฿ ตายตัว ดู calendarHeat.ts) — ไม่ย้อมสีเมื่อ < 2
  const heat = isFuture ? 0 : getCalendarHeatLevel(cellData.exp);

  let cellBg = 'bg-canvas';
  if (isToday) {
    cellBg = 'bg-canvas z-20';
  } else if (isWeekend && !(cellData.inc > 0 || cellData.exp > 0)) {
    cellBg = 'bg-surface';
  }

  const displayedInc = cellData.incItems.slice(0, 1);
  const hiddenIncCount = Math.max(0, cellData.incItems.length - 1);

  const maxItems = dense ? 3 : 4;
  const maxExp = displayedInc.length > 0 ? maxItems - 1 : maxItems;
  const displayedExp = cellData.items.slice(0, maxExp);
  const hiddenExpCount = Math.max(0, cellData.items.length - maxExp);

  let dayBadgeCls = 'text-ink-display font-black';
  if (isToday) {
    dayBadgeCls = 'bg-accent text-on-accent font-black shadow-xs';
  } else if (isWeekend) {
    dayBadgeCls = 'text-weekend font-black';
  }

  return (
    <div
      ref={list.rootRef}
      onClick={() => onSelectDate(dateStr)}
      className={`min-w-0 ${CELL_MIN_H[dense ? 'dense' : 'normal']} flex flex-col relative group select-none border-b border-line/30 ${cellBg} ${list.open ? 'z-50' : ''} hover:bg-surface-hover cursor-pointer transition-none`}
    >
      {heat >= 2 && (
        <div className="absolute inset-0 pointer-events-none" style={{ backgroundColor: CALENDAR_HEAT_COLORS[heat] }} />
      )}
      <div className="absolute inset-0 pointer-events-none bg-surface-hover opacity-0 group-hover:opacity-60" />
      {isToday && (
        // same white ring as the multi-month views; red along the top belongs to a peak day
        <div className="absolute inset-0 pointer-events-none ring-2 ring-inset ring-ink-display/80 z-40" />
      )}
      {heat === 4 && (
        <div className="absolute top-0 inset-x-0 h-[2.5px] pointer-events-none z-40 bg-expense" />
      )}

      {monthEdgeTop && (
        <div className="absolute -top-px -inset-x-px h-[2px] pointer-events-none z-40 bg-ink-muted/40" />
      )}
      {monthEdgeLeft && (
        <div className="absolute -left-px -top-px -bottom-px w-[2px] pointer-events-none z-40 bg-ink-muted/40" />
      )}

      {/* Header ของแต่ละวัน: เลขวัน · ป้ายเงินเดือน + โน้ต (กินที่ที่เหลือ) · ตัวเลือกประเภทวัน — บรรทัดเดียวเสมอ */}
      <div className="flex items-center justify-between gap-1.5 px-2 py-1.5 shrink-0 border-b z-30 relative border-line/30 bg-surface/50">
        <div className="flex items-center gap-1.5 flex-1 min-w-0">
          {/* ตัวเลขวันเป็นปุ่ม: ทางเข้ารายละเอียดวันสำหรับคีย์บอร์ด (ทั้งช่องยังคลิกได้ด้วยเมาส์) */}
          <button
            type="button"
            data-day={dateStr}
            tabIndex={tabIndex}
            onClick={(e) => { e.stopPropagation(); onSelectDate(dateStr); }}
            aria-label={`ดูรายละเอียดวันที่ ${day}`}
            aria-current={isToday ? 'date' : undefined}
            className={`text-[12px] leading-none min-w-[20px] px-1 whitespace-nowrap h-5 flex items-center justify-center rounded-sm shrink-0 tabular-nums tracking-tight cursor-pointer ${dayBadgeCls}`}
          >
            {day}
          </button>
          {/* ป้ายเงินเดือน + โน้ต ต่อจากเลขวัน; hover แล้วหายไป ปุ่ม + ขึ้นแทนที่ตรงนั้น
              โน้ตยาวเกินตัดด้วย … (ข้อความเต็มดูที่ title) · ตัดเฉพาะแนวนอน (overflow-x-clip): overflow-hidden ตัดสระ/วรรณยุกต์ไทย */}
          {(isPayDay || note || handleOpenAddModal) && (
            <span className="relative flex items-center flex-1 min-w-0 h-5">
              <span className={`flex items-center gap-1.5 min-w-0 ${handleOpenAddModal ? 'group-hover:opacity-0 group-focus-within:opacity-0' : ''}`}>
                {isPayDay && (
                  <span
                    className="flex items-center justify-center w-5 h-5 shrink-0 text-income bg-income/10 rounded-sm"
                    title={`วันที่ ${PAY_DAY} วันเงินเดือนเข้า (เริ่มรอบใหม่)`}
                    aria-label={`วันที่ ${PAY_DAY} วันเงินเดือนเข้า`}
                  >
                    <Banknote className="w-3.5 h-3.5" />
                  </span>
                )}
                {note && (
                  <span className="flex items-center gap-1 min-w-0 overflow-x-clip text-[11px] leading-none text-ink-body" title={note}>
                    <CategoryGlyph icon={noteIcon || DEFAULT_NOTE_ICON} size={12} className="shrink-0 text-ink-soft" />
                    <span className="truncate min-w-0">{note}</span>
                  </span>
                )}
              </span>
              {handleOpenAddModal && (
                <button
                  type="button"
                  tabIndex={tabIndex}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleOpenAddModal(dateStr);
                  }}
                  className="absolute left-0 top-0 w-5 h-5 flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 group-focus-within:opacity-100 text-accent-ink hover:text-ink-display transition-none cursor-pointer"
                  title="เพิ่มรายการวันนี้"
                  aria-label={`เพิ่มรายการวันที่ ${day}`}
                >
                  <PlusCircle className="w-4 h-4" />
                </button>
              )}
            </span>
          )}
        </div>
        <DayTypeSelect
          value={dayType}
          onChange={(val) => handleDayTypeChange(dateStr, val)}
          dayTypeConfig={dayTypeConfig}
          dateStr={dateStr}
          size="xs"
          tabIndex={tabIndex}
        />
      </div>

      {/* ส่วนแสดงรายการธุรกรรม — ระหว่างโหลด (เลื่อนไปเดือนข้างหน้า) เป็นแท่ง skeleton แบบเดียวกับ CalendarSkeleton;
          key เปลี่ยนตอนข้อมูลมา → รายการ fade เข้าแทน skeleton */}
      {loading ? (
        <div key="loading" className="flex flex-col grow gap-1.5 p-2" aria-hidden="true">
          {dayNum % 3 === 0 && <div className="h-3 w-14 bg-surface-elevated animate-pulse" />}
          {dayNum % 4 === 0 && <div className="h-3 w-16 bg-surface-elevated animate-pulse" />}
          {dayNum % 5 === 0 && <div className="h-3 w-12 bg-surface-elevated animate-pulse" />}
        </div>
      ) : (
      <div
        key="rows"
        className={`flex flex-col grow gap-0.5 px-2 py-1.5 overflow-hidden z-10 text-left w-full min-w-0 font-normal select-none ${fadeRows ? 'm-fade-in' : ''}`}
      >
        {(cellData.exp > 0 || cellData.inc > 0 || hiddenExpCount > 0) && (
          <div className="flex justify-between items-center gap-x-1 mb-0.5 text-[11px] font-black border-b border-line/20 pb-0.5">
             {/* บรรทัดเดียวเสมอ: ฝั่งรายจ่ายไม่หด ยอดรายรับใช้ที่เหลือ ถ้าไม่พอย่อเป็น ฿25.1k (FitIncome) */}
             {(cellData.exp > 0 || hiddenExpCount > 0 || isFuture) ? (
              <span className="shrink-0 tabular-nums tracking-tight flex items-center gap-1 whitespace-nowrap">
                {isFuture && <span className="font-semibold text-ink-muted" title="ลงล่วงหน้า ยังไม่ถึงวันที่">แผน</span>}
                {cellData.exp > 0 && (
                  <span className={isFuture ? 'text-ink-body' : `-ml-1.5 px-1.5 rounded-pill ${CALENDAR_HEAT_CHIP[heat]}`}>{formatBahtShort(cellData.exp)}</span>
                )}
                {hiddenExpCount > 0 && <MoreButton count={hiddenExpCount} tone={isFuture ? 'plan' : 'expense'} tabIndex={tabIndex} onOpen={() => list.setOpen(o => !o)} open={list.open} triggerRef={list.triggerRef} />}
              </span>
             ) : <span />}
             {cellData.inc > 0 && (
              <span className={`min-w-0 flex-1 justify-end ${isFuture ? 'text-ink-body' : 'text-income'} tabular-nums tracking-tight flex items-center gap-1 whitespace-nowrap`}>
                {hiddenIncCount > 0 && <MoreButton count={hiddenIncCount} tone={isFuture ? 'plan' : 'income'} tabIndex={tabIndex} onOpen={() => list.setOpen(o => !o)} open={list.open} triggerRef={hiddenExpCount > 0 ? undefined : list.triggerRef} />}
                <FitIncome baht={cellData.inc} />
              </span>
            )}
          </div>
        )}

        {/* Render Income Transaction */}
        {displayedInc.map(tx => {
          const color = tx._catObj?.color || tc('income');
          return (
            <div
              key={`inc_${tx.id}`}
              className="flex items-center gap-1.5 min-w-0 text-[11px] leading-tight py-0.5 group/tx"
              title={`${tx.description || tx.category} — ${formatBaht(tx.amount)}`}
            >
              <div className={`w-[3px] h-3.5 rounded-full shrink-0 ${isFuture ? 'opacity-50' : ''}`} style={{ backgroundColor: color }} />
              <FitLabel
                text={tx.description || tx.category}
                className={`truncate min-w-0 font-medium ${isFuture ? 'text-ink-muted' : 'text-ink-soft'} flex-1 group-hover/tx:text-ink-display transition-none`}
              />
              <span className={`font-bold shrink-0 ml-1 pr-0.5 tabular-nums tracking-tight ${isFuture ? 'text-ink-muted' : 'text-income'}`}>
                +{formatAmount(tx.amount)}
              </span>
            </div>
          );
        })}

        {/* Render Expense Transactions (แถวลงทุน/ออมอยู่ในลิสต์ด้วย แต่ไม่รวมในยอดรายจ่าย — สีเขียวแยกให้เห็น; ยอดรายแถวเป็นสีเทา สีแดงอยู่ที่ยอดรวมวันเท่านั้น) */}
        {displayedExp.map(tx => {
          const color = tx._catObj?.color || tc('ink-muted');
          return (
            <div
              key={`exp_${tx.id}`}
              className="flex items-center gap-1.5 min-w-0 text-[11px] leading-tight py-0.5 group/tx"
              title={`${tx.description || tx.category} — ${formatBaht(tx.amount)}`}
            >
              <div className={`w-[3px] h-3.5 rounded-full shrink-0 ${isFuture ? 'opacity-50' : ''}`} style={{ backgroundColor: color }} />
              <FitLabel
                text={tx.description || tx.category}
                className={`truncate min-w-0 font-medium ${isFuture ? 'text-ink-muted' : 'text-ink-soft'} flex-1 group-hover/tx:text-ink-display transition-none`}
              />
              <span className={`font-bold shrink-0 ml-1 pr-0.5 tabular-nums tracking-tight ${isFuture ? 'text-ink-muted' : tx.group_type === 'savings' ? 'text-savings' : 'text-ink-soft'}`}>
                {formatAmount(tx.amount)}
              </span>
            </div>
          );
        })}
      </div>
      )}

      {list.open && (
        <div
          role="dialog"
          aria-label={`รายการทั้งหมดวันที่ ${Number(dateStr.slice(8, 10))}`}
          onClick={e => e.stopPropagation()}
          className={`absolute w-[max(100%,260px)] z-50 bg-surface-elevated border border-line-strong shadow-[0_8px_24px_rgb(0_0_0/calc(0.5*var(--shadow-k)))] cursor-default ${alignRight ? 'right-0' : 'left-0'} ${popUp ? 'bottom-0' : 'top-0'}`}
        >
          <div className="flex items-center justify-between px-3 py-2 border-b border-line">
            <span className="text-xs font-bold text-ink-display">
              {cellData.items.length + cellData.incItems.length} รายการ
            </span>
            <button type="button" onClick={() => list.setOpen(false)} aria-label="ปิด" className="p-1 text-ink-muted hover:text-ink-display">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <ul className="max-h-[240px] overflow-y-auto custom-scrollbar py-1">
            {[...cellData.incItems.map(tx => ({ tx, inc: true })), ...cellData.items.map(tx => ({ tx, inc: false }))].map(({ tx, inc }) => (
              <li key={`${inc ? 'i' : 'e'}_${tx.id}`} className="flex items-center gap-2 px-3 py-1.5 text-xs">
                <span className="w-[3px] h-3.5 shrink-0" style={{ backgroundColor: tx._catObj?.color || tc(inc ? 'income' : 'gray-300') }} />
                <span className="flex-1 min-w-0 truncate text-ink-soft" title={tx.description || tx.category}>{tx.description || tx.category}</span>
                <span className={`shrink-0 font-bold tabular-nums ${inc ? 'text-income' : tx.group_type === 'savings' ? 'text-savings' : 'text-ink-soft'}`}>
                  {inc ? '+' : ''}{formatMoney(tx.amount)}
                </span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => { list.setOpen(false); onSelectDate(dateStr); }}
            className="w-full px-3 py-2 border-t border-line text-left text-xs font-bold text-accent-ink hover:bg-surface-hover"
          >
            เปิดรายละเอียดวันนี้
          </button>
        </div>
      )}
    </div>
  );
});

function MoreButton({ count, tone, tabIndex, open, onOpen, triggerRef }: {
  count: number;
  tone: 'expense' | 'income' | 'plan';
  tabIndex: number;
  open: boolean;
  onOpen: () => void;
  triggerRef?: React.RefObject<HTMLButtonElement | null>;
}) {
  return (
    <button
      type="button"
      ref={triggerRef}
      tabIndex={tabIndex}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-label={`ดูอีก ${count} ${tone === 'income' ? 'รายรับ' : 'รายการ'}`}
      title="ดูรายการทั้งหมด"
      onClick={e => { e.stopPropagation(); onOpen(); }}
      // the ::after widens the click area: a near miss would open the day instead
      className={`relative z-10 px-1.5 after:absolute after:-inset-x-2 after:-inset-y-1.5 after:content-[''] rounded-pill border text-[11px] font-black tabular-nums shrink-0 ${
        tone === 'plan'
          ? 'text-ink-body bg-surface-elevated border-line hover:text-ink-display'
          : tone === 'expense'
          ? 'text-expense bg-expense/10 border-expense/30 hover:bg-expense hover:text-canvas'
          : 'text-income bg-income/10 border-income/30 hover:bg-income hover:text-canvas'
      }`}
    >
      +{count}
    </button>
  );
}

export default CalendarDayCell;
