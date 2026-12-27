import { THAI_MONTHS_SHORT, getThaiDayInfo } from '@/utils/formatters';
import { isOpen, isOverdue, type CountdownRow } from '@/utils/countdown';

/** "ศ. 25 ธ.ค. 2026" */
export const formatLongDate = (iso: string) =>
  `${getThaiDayInfo(iso)?.label ?? ''} ${Number(iso.slice(8, 10))} ${THAI_MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`.trim();

/** the date line of a row: "ศ. 25 ธ.ค. 2026", or "1 ม.ค. – 8 เม.ย. 2027" for a range */
export const rowDates = ({ status: { target, span } }: CountdownRow) => {
  if (!span) return formatLongDate(target);
  const day = (iso: string) => `${Number(iso.slice(8, 10))} ${THAI_MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]}`;
  const [startYear, endYear] = [span.start.slice(0, 4), span.end.slice(0, 4)];
  return `${day(span.start)}${startYear === endYear ? '' : ` ${startYear}`} – ${day(span.end)} ${endYear}`;
};

/** how it repeats, with the round where there is one: "ทุก 6 เดือน" / "ครบรอบปีที่ 3" / "รอบเดือนที่ 18"; null for a one-off */
export const scheduleLabel = (row: CountdownRow) =>
  [repeatLabel(row), row.status.skipped && 'ทำรอบนี้แล้ว'].filter(Boolean).join(' · ') || null;

const repeatLabel = ({ event, status }: CountdownRow) => {
  if (event.everyMonths) return `ทุก ${event.everyMonths} เดือน`;
  if (event.repeat === 'none') return null;
  if (event.repeat === 'yearly') return status.round && !status.span ? `ครบรอบปีที่ ${status.round}` : 'ทุกปี';
  return status.round ? `รอบเดือนที่ ${status.round}` : 'ทุกเดือน';
};

/**
 * one even tint of the event's colour, laid over the background so hover and selected fills still show through.
 * Small text on it is ink-soft, to keep 4.5:1 on any colour
 */
export const colorWash = (color: string | null) =>
  color ? { backgroundImage: `linear-gradient(${color}24, ${color}24)` } : undefined;

/** the word in front of the day count */
export const countWord = (row: CountdownRow) => {
  if (isOverdue(row)) return 'เลยกำหนด';
  if (row.status.days < 0) return 'ผ่านมา';
  if (row.status.span) return isOpen(row) ? 'เหลือ' : 'เริ่มใน';
  return 'อีก';
};

/** what stands in for the count on the day itself */
export const todayWord = (row: CountdownRow) => (row.status.span ? 'วันสุดท้าย' : 'วันนี้');
