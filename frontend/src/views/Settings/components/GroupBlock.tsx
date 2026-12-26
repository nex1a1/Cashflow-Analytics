import { memo, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import ConfirmDeleteButton from '@/components/shared/ConfirmDeleteButton';
import IconPicker from '@/components/shared/IconPicker';
import AllocationSelect from '@/components/shared/AllocationSelect';
import { groupRenameWarning } from '@/utils/nameLinks';
import ColorPicker from '@/components/shared/ColorPicker';
import NameInput from './NameInput';
import FlipBox from './FlipBox';
import CategoryRow from './CategoryRow';
import { DROP_LINE, useDragSort } from '../useDragSort';
import type { Category, CashflowGroup } from '@/types';

export interface GroupBlockProps {
  group: CashflowGroup;
  /** drag handle of the group itself */
  grip: ReactNode;
  isNew: boolean;
  /** this group's categories, in order */
  categories: Category[];
  /** groups of the same type, for moving a category */
  groups: CashflowGroup[];
  counts: Record<string, number> | null;
  newCatId: string | null;
  onChangeGroup: (id: string, field: string, value: unknown) => unknown;
  onDeleteGroup: (id: string) => void;
  onAddCategory: (type: string, groupId: string) => void;
  onChangeCategory: (id: string, field: string, value: unknown) => unknown;
  onDeleteCategory: (id: string) => void;
  onReorderCategories: (ids: string[]) => void;
}

/** One group: its own settings on the head row, its categories under it. */
const GroupBlock = memo(function GroupBlock({
  group, grip, isNew, categories, groups, counts, newCatId,
  onChangeGroup, onDeleteGroup, onAddCategory, onChangeCategory, onDeleteCategory, onReorderCategories,
}: GroupBlockProps) {
  const sort = useDragSort(categories.map(c => c.id), onReorderCategories);
  const total = counts && categories.reduce((n, c) => n + (counts[c.id] ?? 0), 0);

  return (
    <div className="border border-line bg-surface">
      <div className="flex items-start gap-1.5 pl-1 pr-2 py-1 border-b border-line bg-canvas/40">
        {grip}
        <span className="h-7 flex items-center"><ColorPicker color={group.color || '#64748B'} label={group.name} onChange={c => onChangeGroup(group.id, 'color', c)} /></span>
        <IconPicker icon={group.icon} color={group.color} label={group.name} onChange={v => onChangeGroup(group.id, 'icon', v)} compact />
        <NameInput
          value={group.name}
          label={`ชื่อกลุ่ม ${group.name}`}
          requiredMessage="ต้องมีชื่อกลุ่ม"
          placeholder="ชื่อกลุ่ม"
          isNew={isNew}
          warn={group.type === 'expense' ? next => groupRenameWarning(group.name, next) : undefined}
          onSave={v => onChangeGroup(group.id, 'name', v)}
          className="font-bold"
        />
        {group.type === 'expense' && (
          <div className="w-[92px] h-7 shrink-0 flex items-center">
            <AllocationSelect value={group.allocation_type || 'want'} onChange={v => onChangeGroup(group.id, 'allocation_type', v)} />
          </div>
        )}
        <button
          type="button"
          onClick={() => onAddCategory(group.type, group.id)}
          title={`เพิ่มหมวดหมู่ใน ${group.name}`}
          aria-label={`เพิ่มหมวดหมู่ใน ${group.name}`}
          className="shrink-0 h-7 px-2 inline-flex items-center gap-1 border border-line rounded-sm bg-surface text-[11px] font-bold text-ink-body hover:text-ink-display hover:bg-surface-hover cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> หมวด
        </button>
        <span className="w-12 h-7 shrink-0 flex items-center justify-end text-[11px] font-bold tabular-nums text-ink-body" title={total ? `รวม ${total.toLocaleString()} รายการในกลุ่มนี้ (นับทุกเดือน)` : undefined}>
          {total === null ? '' : total.toLocaleString()}
        </span>
        <span className="h-7 flex items-center">
          <ConfirmDeleteButton
            onConfirm={() => onDeleteGroup(group.id)}
            disabled={categories.length > 0}
            tooltip={categories.length > 0 ? 'ลบไม่ได้ ต้องย้ายหรือลบหมวดในกลุ่มนี้ก่อน' : 'ลบกลุ่ม'}
            itemLabel={group.name}
          />
        </span>
      </div>
      <FlipBox>
        {categories.map(cat => (
          <div key={cat.id} data-flip-id={cat.id} className={`border-b border-line/50 last:border-0 ${DROP_LINE}`} {...sort.row(cat.id)}>
            <CategoryRow
              cat={cat}
              isNew={cat.id === newCatId}
              grip={sort.grip(cat.id, cat.name)}
              count={counts ? counts[cat.id] ?? 0 : undefined}
              groups={groups}
              onChange={onChangeCategory}
              onDelete={onDeleteCategory}
            />
          </div>
        ))}
      </FlipBox>
      {categories.length === 0 && <p className="px-3 py-2 text-[11px] text-ink-muted">ยังไม่มีหมวดหมู่ในกลุ่มนี้</p>}
    </div>
  );
});

export default GroupBlock;
