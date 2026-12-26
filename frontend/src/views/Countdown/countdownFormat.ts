import { THAI_MONTHS_SHORT, getThaiDayInfo } from '@/utils/formatters';
import { isOverdue, type CountdownRow } from '@/utils/countdown';

/** "ศ. 25 ธ.ค. 2026" */
export const formatLongDate = (iso: string) =>
  `${getThaiDayInfo(iso)?.label ?? ''} ${Number(iso.slice(8, 10))} ${THAI_MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`.trim();

/** how it repeats, with the round where there is one: "ทุก 6 เดือน" / "ครบรอบปีที่ 3" / "รอบเดือนที่ 18"; null for a one-off */
export const scheduleLabel = ({ event, status }: CountdownRow) => {
  if (event.everyMonths) return `ทุก ${event.everyMonths} เดือน`;
  if (event.repeat === 'none') return null;
  if (event.repeat === 'yearly') return status.round ? `ครบรอบปีที่ ${status.round}` : 'ทุกปี';
  return status.round ? `รอบเดือนที่ ${status.round}` : 'ทุกเดือน';
};

/** the word in front of the day count */
export const countWord = (row: CountdownRow) => (isOverdue(row) ? 'เลยกำหนด' : row.status.days > 0 ? 'อีก' : 'ผ่านมา');
