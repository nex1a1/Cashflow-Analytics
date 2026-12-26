import { memo, type Ref } from 'react';
import { X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { formatBaht, formatThaiDateShort } from '../../../../utils/formatters';
import { TransactionDisplay, Category } from '../../../../types';
import CategoryGlyph from '../../../../components/shared/CategoryGlyph';

import { tc, FONT_MONO } from '@/constants/theme';
export interface TooltipData {
  x: number;
  y: number;
  bottom?: number;
  /** Pinned tooltips keep the side they opened on, so scrolling doesn't flip them. */
  below?: boolean;
  cat?: Category;
  date: string;
  items: TransactionDisplay[];
}

interface HeatmapTooltipProps {
  tooltip: TooltipData | null;
  /** Clicked open: takes the mouse (scrollable list) and shows a close button. */
  pinned?: boolean;
  onClose?: () => void;
  panelRef?: Ref<HTMLDivElement>;
}

const HeatmapTooltip = memo(function HeatmapTooltip({ tooltip, pinned = false, onClose, panelRef }: HeatmapTooltipProps) {
  const isVisible = !!tooltip;

  if (!isVisible || typeof document === 'undefined') return null;

  // Smart position: if cell is near the top of the viewport (< 220px), show tooltip below the cell
  const isNearTop = tooltip.below ?? tooltip.y < 220;
  let topPos = `${tooltip.y - 8}px`;
  if (isNearTop) {
    topPos = tooltip.bottom ? `${tooltip.bottom + 8}px` : `${tooltip.y + 36}px`;
  }
  const transformStyle = isNearTop ? 'translate(-50%, 0%)' : 'translate(-50%, -100%)';

  return createPortal(
    <div
      ref={panelRef}
      data-heatmap-tip=""
      className={`fixed z-99999 ${pinned ? 'pointer-events-auto' : 'pointer-events-none'}`}
      {...(pinned ? { role: 'dialog', 'aria-label': `${tooltip.cat?.name ?? ''} ${formatThaiDateShort(tooltip.date)}` } : {})}
      style={{ 
        left: `${tooltip.x}px`,
        top: topPos,
        transform: transformStyle,
        position: 'fixed',
        // A pin always takes over a hover tooltip that is already on screen, so the global
        // [role="dialog"] pop-in would make the box vanish and pop back: no entrance here.
        animation: 'none',
      }}
    >
      <div style={{
        background: tc('canvas'),
        border: '1px solid rgb(var(--overlay) / 0.1)',
        borderRadius: 0,
        boxShadow: '0 16px 40px rgb(0 0 0 / calc(0.7 * var(--shadow-k)))',
        minWidth: 240,
        maxWidth: 320,
        overflow: 'hidden',
      }}>
        <div style={{
          padding: '10px 14px',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          borderBottom: '1px solid rgb(var(--overlay) / 0.06)',
          background: `${tooltip.cat?.color}12`,
        }}>
          <CategoryGlyph icon={tooltip.cat?.icon} color={tooltip.cat?.color} size={18} />
          <div>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 900, color: tc('ink-display'), lineHeight: 1.2, fontFamily: FONT_MONO, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              {tooltip.cat?.name}
            </p>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: tc('ink-body'), lineHeight: 1.3, marginTop: 2, fontFamily: FONT_MONO, letterSpacing: '0.02em' }}>
              {formatThaiDateShort(tooltip.date)}
            </p>
          </div>
          {/* Hint and close button share one grid cell, so pinning swaps them without changing the
              box width (the box is centred on its cell, a width change would slide it sideways). */}
          <div style={{ marginLeft: 'auto', display: 'grid', alignItems: 'center', justifyItems: 'end' }}>
            <span aria-hidden={pinned || undefined}
              style={{ gridArea: '1 / 1', fontSize: 11, color: tc('ink-muted'), whiteSpace: 'nowrap', visibility: pinned ? 'hidden' : 'visible' }}>
              คลิกเพื่อค้างไว้
            </span>
            {/* Rendered (hidden) on the hover tooltip too, so the header height doesn't change either. */}
            <button type="button" onClick={onClose} aria-label="ปิด" title="ปิด (Esc)"
              tabIndex={pinned ? undefined : -1} aria-hidden={!pinned || undefined}
              style={{ gridArea: '1 / 1', visibility: pinned ? 'visible' : 'hidden' }}
              className="p-1 text-ink-muted hover:text-ink-display hover:bg-surface-elevated">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div style={{ maxHeight: 240, overflowY: 'auto' }} className="custom-scrollbar">
          {tooltip.items.map((item, i) => (
            <div key={item.id || `${item.description}-${item.amount}-${item.date || i}`} style={{
              padding: '6px 14px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 12,
              borderBottom: i < tooltip.items.length - 1
                ? '1px solid rgb(var(--overlay) / 0.04)' : 'none',
            }}>
              <p style={{ margin: 0, fontSize: 11, color: tc('gray-300'), flex: 1, lineHeight: 1.4, fontWeight: 500 }}>
                {item.description || <span style={{ opacity: 0.3, fontStyle: 'italic' }}>ไม่มีรายละเอียด</span>}
              </p>
              <p style={{ margin: 0, fontSize: 11, fontWeight: 900, color: tc('expense'), whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontFamily: FONT_MONO }}>
                {formatBaht(Number.parseFloat(String(item.amount)) || 0)}
              </p>
            </div>
          ))}
        </div>
        {tooltip.items.length > 1 && (
          <div style={{
            padding: '6px 14px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderTop: '1px solid rgb(var(--overlay) / 0.06)',
            background: 'rgb(var(--overlay) / 0.02)',
          }}>
            <p style={{ margin: 0, fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.1em', color: tc('ink-muted'), fontFamily: FONT_MONO }}>
              รวม {tooltip.items.length} รายการ
            </p>
            <p style={{ margin: 0, fontSize: 12, fontWeight: 900, color: tc('expense'), fontVariantNumeric: 'tabular-nums', fontFamily: FONT_MONO }}>
              {formatBaht(tooltip.items.reduce((s, t) => s + (Number.parseFloat(String(t.amount)) || 0), 0))}
            </p>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
});

export default HeatmapTooltip;
