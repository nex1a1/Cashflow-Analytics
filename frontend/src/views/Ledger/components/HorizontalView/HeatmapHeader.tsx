import React, { memo } from 'react';
import { Category } from '../../../../types';
import CategoryGlyph from '../../../../components/shared/CategoryGlyph';

import { tc, readable } from '@/constants/theme';
interface HeatmapHeaderProps {
  activeCategories: Category[];
  /** columns too narrow for names: icon only, the name moves to a tooltip and screen readers */
  dense?: boolean;
  bgHead: string;
  border: string;
  border2: string;
}

const HeatmapHeader = memo(function HeatmapHeader({
  activeCategories, dense = false, bgHead, border, border2
}: HeatmapHeaderProps) {
  return (
    <thead>
      <tr>
        <th style={{
          position: 'sticky', top: 0, left: 0, zIndex: 50,
          background: bgHead,
          borderBottom: `1.5px solid ${border2}`,
          borderRight: `1px solid ${border}`,
          boxShadow: '2px 0 5px rgb(0 0 0 / calc(0.3 * var(--shadow-k)))',
          padding: '4px',
          textAlign: 'center',
          fontSize: 11,
          fontWeight: 900,
          letterSpacing: '0.02em',
          color: tc('ink-muted'),
        }}>วันที่</th>

        {activeCategories.map((cat, idx) => (
          <th key={cat.id}
            title={dense ? cat.name : undefined}
            className={`heatmap-header-cell col-idx-${idx}`}
            style={{
              position: 'sticky', top: 0, zIndex: 40,
              background: bgHead,
              borderBottom: `2px solid ${border2}`,
              borderTop: `2px solid transparent`,
              borderRight: `1px solid ${border}`,
              padding: '2px 1px',
              overflow: 'visible',
              '--cat-color': cat.color,
              '--cat-color-20': `${cat.color}20`,
              '--cat-color-30': `${cat.color}30`,
            } as React.CSSProperties}
          >
            <div 
              className="heatmap-header-div"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                padding: '4px 2px 5px',
                borderRadius: 0,
                border: '1px solid rgb(var(--overlay) / 0.08)',
                background: `${cat.color}08`,
                position: 'relative',
                zIndex: 1,
                cursor: 'default',
                width: '92%',
                margin: '0 auto',
              }}
            >
              <CategoryGlyph icon={cat.icon} color={cat.color} size={dense ? 18 : 16} />
              {dense ? <span className="sr-only">{cat.name}</span> : <span style={{
                fontSize: 11,
                fontWeight: 900,
                color: readable(cat.color),
                lineHeight: 1.1,
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                display: 'block',
                textAlign: 'center',
                letterSpacing: '-0.01em',
                padding: '0 2px',
              }} title={cat.name}>{cat.name}</span>}
            </div>
          </th>
        ))}

        <th style={{
          position: 'sticky', top: 0, right: 0, zIndex: 50,
          background: bgHead,
          borderBottom: `1.5px solid ${border2}`,
          borderLeft: `1px solid ${border}`,
          boxShadow: '-2px 0 5px rgb(0 0 0 / calc(0.3 * var(--shadow-k)))',
          padding: '4px 6px',
          textAlign: 'right',
          fontSize: 12,
          fontWeight: 900,
          color: tc('ink-muted'),
        }}>รวมรายวัน</th>
      </tr>
    </thead>
  );
});

export default HeatmapHeader;
