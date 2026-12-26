import { memo, useMemo, type ReactNode } from 'react';
import SectionCard from './SectionCard';
import GroupBlock, { type GroupBlockProps } from './GroupBlock';
import CategoryRow from './CategoryRow';
import FlipBox from './FlipBox';
import { DROP_LINE, useDragSort } from '../useDragSort';
import type { Category, CashflowGroup } from '@/types';

type Shared = Pick<GroupBlockProps, 'counts' | 'newCatId' | 'onChangeGroup' | 'onDeleteGroup' | 'onAddCategory' | 'onChangeCategory' | 'onDeleteCategory' | 'onReorderCategories'>;

export interface TypeSectionProps extends Shared {
  type: CashflowGroup['type'];
  title: string;
  icon: ReactNode;
  accentColor: string;
  hint?: string;
  /** spread the groups over two columns */
  wide?: boolean;
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  newGroupId: string | null;
  onAddGroup: (type: CashflowGroup['type']) => void;
  onReorderGroups: (ids: string[]) => void;
}

const byOrder = (a: { order_index?: number }, b: { order_index?: number }) => (a.order_index ?? 0) - (b.order_index ?? 0);

/** All groups of one type (expense, income, investing), each with its categories. */
const TypeSection = memo(function TypeSection({
  type, title, icon, accentColor, hint, wide = false, categories, cashflowGroups, newGroupId, onAddGroup, onReorderGroups, ...shared
}: TypeSectionProps) {
  const groups = useMemo(() => cashflowGroups.filter(g => g.type === type).sort(byOrder), [cashflowGroups, type]);
  const cats = useMemo(() => categories.filter(c => c.type === type).sort(byOrder), [categories, type]);
  const sort = useDragSort(groups.map(g => g.id), onReorderGroups);
  const loose = cats.filter(c => !groups.some(g => g.id === c.cashflowGroup));

  return (
    <SectionCard accentColor={accentColor} icon={icon} title={title} badge={cats.length} action={{ label: 'เพิ่มกลุ่ม', onClick: () => onAddGroup(type) }}>
      {hint && <p className="px-3.5 pt-2.5 text-[11px] leading-relaxed text-ink-body">{hint}</p>}
      {loose.length > 0 && (
        <div className="mx-3 mt-3 border tint-border [--tint-border-color:rgb(var(--warn)/0.5)]">
          <p className="px-3 pt-2 text-[11px] font-bold text-warn">ยังไม่มีกลุ่ม เลือกกลุ่มให้หมวดเหล่านี้ก่อน</p>
          {loose.map(c => (
            <CategoryRow key={c.id} cat={c} groups={groups} count={shared.counts ? shared.counts[c.id] ?? 0 : undefined}
              onChange={shared.onChangeCategory} onDelete={shared.onDeleteCategory} />
          ))}
        </div>
      )}
      <FlipBox className={`p-3 ${wide ? 'xl:columns-2 xl:gap-3' : ''}`}>
        {groups.map(g => (
          <div key={g.id} data-flip-id={`group-${g.id}`} className={`break-inside-avoid mb-3 last:mb-0 ${DROP_LINE}`} {...sort.row(g.id)}>
            <GroupBlock
              {...shared}
              group={g}
              groups={groups}
              grip={sort.grip(g.id, g.name)}
              isNew={g.id === newGroupId}
              categories={cats.filter(c => c.cashflowGroup === g.id)}
            />
          </div>
        ))}
        {groups.length === 0 && <p className="text-center py-4 text-xs text-ink-muted">ยังไม่มีกลุ่ม กด "เพิ่มกลุ่ม" ก่อน แล้วค่อยเพิ่มหมวดหมู่</p>}
      </FlipBox>
    </SectionCard>
  );
});

export default TypeSection;
