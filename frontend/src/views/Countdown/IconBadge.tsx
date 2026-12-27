import CategoryGlyph from '@/components/shared/CategoryGlyph';
import { contrast, tc } from '@/constants/theme';

/** round badge filled with the event's colour, the glyph in whichever of black or white reads better on it */
export default function IconBadge({ icon, color }: { icon: string | null; color: string | null }) {
  const glyph = color && (contrast(color, tc('canvas')) >= contrast(color, tc('ink-display')) ? tc('canvas') : tc('ink-display'));
  return (
    <span className={`shrink-0 w-9 h-9 flex items-center justify-center rounded-full ${color ? '' : 'bg-surface-elevated'}`}
      style={color ? { backgroundColor: color } : undefined}>
      <CategoryGlyph icon={icon ?? 'calendar'} color={glyph} size={18} />
    </span>
  );
}
