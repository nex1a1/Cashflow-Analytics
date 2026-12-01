import { THAI_MONTHS_SHORT, getThaiDayInfo } from '@/utils/formatters';
import type { CountdownRow } from '@/utils/countdown';

/** "ศ. 25 ธ.ค. 2026" */
export const formatLongDate = (iso: string) =>
  `${getThaiDayInfo(iso)?.label ?? ''} ${Number(iso.slice(8, 10))} ${THAI_MONTHS_SHORT[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`.trim();

/** "ครบรอบปีที่ 3" / "รอบเดือนที่ 18"; null for one-off events and a series that has not started */
export const roundLabel = ({ event, status }: CountdownRow) => {
  if (!status.round) return null;
  return event.repeat === 'yearly' ? `ครบรอบปีที่ ${status.round}` : `รอบเดือนที่ ${status.round}`;
};
