import type { CSSProperties } from 'react';
import { DayType } from '@/types';
import { readable } from '@/constants/theme';
import { hexToRgb } from './formatters';

/** The coloured day-type badge: the picker in each day cell and the day counts over the calendar share this look. */
export const DAY_TYPE_BADGE = 'day-type-badge font-black border rounded-pill inline-flex items-center justify-center text-center leading-none select-none';
export const DAY_TYPE_BADGE_XS = 'h-[23px] px-3.5 min-w-[64px] text-[11px]';

/** Its colours. The small badge repeats down a whole month, so a work day's is fainter there. */
export function dayTypeBadgeStyle(dt: DayType | undefined, size: 'xs' | 'sm' = 'xs'): CSSProperties {
  const color = dt?.color || '#64748b';
  const rgb = hexToRgb(color);
  const faint = size === 'xs' && (dt?.id === 'work' || dt?.name === 'work' || dt?.label === 'ทำงาน');
  return {
    backgroundColor: `rgba(${rgb}, ${faint ? 0.06 : 0.12})`,
    borderColor: `rgba(${rgb}, ${faint ? 0.2 : 0.35})`,
    color: readable(color),
  };
}
