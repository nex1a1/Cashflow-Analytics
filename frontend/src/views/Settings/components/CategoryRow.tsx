import { memo, useMemo, type ReactNode } from 'react';
import Dropdown from '@/components/shared/Dropdown';
import ConfirmDeleteButton from '@/components/shared/ConfirmDeleteButton';
import IconPicker from '@/components/shared/IconPicker';
import { categoryRenameWarning } from '@/utils/nameLinks';
import NameInput from './NameInput';
import type { Category, CashflowGroup } from '@/types';

export interface CategoryRowProps {
  cat: Category;
  isNew?: boolean;
  /** drag handle; none for a category waiting for a group */
  grip?: ReactNode;
  /** transactions using it, all time; undefined = not known yet */
  count?: number;
  /** groups of the same type */
  groups: CashflowGroup[];
  onChange: (id: string, field: string, value: unknown) => unknown;
  onDelete: (id: string) => void;
}

const CategoryRow = memo(({ cat, isNew, grip, count, groups, onChange, onDelete }: CategoryRowProps) => {
  const group = groups.find(g => g.id === cat.cashflowGroup);
  const others = useMemo(
    () => groups.filter(g => g.id !== cat.cashflowGroup).map(g => ({ value: g.id, label: g.name, color: g.color })),
    [groups, cat.cashflowGroup],
  );

  return (
    <div className="flex items-start gap-1.5 pl-1 pr-2 py-[3px] group/cat hover:bg-surface-hover/40">
      {grip}
      <IconPicker icon={cat.icon} color={cat.color} label={cat.name} onChange={v => onChange(cat.id, 'icon', v)} compact />
      <NameInput
        value={cat.name || ''}
        label={`ชื่อหมวดหมู่ ${cat.name}`}
        requiredMessage="ต้องมีชื่อหมวดหมู่"
        placeholder="ชื่อหมวดหมู่"
        isNew={isNew}
        warn={next => categoryRenameWarning(cat.name, next, group?.name ?? '')}
        onSave={v => onChange(cat.id, 'name', v)}
        className="font-semibold"
      />
      {others.length > 0 && (
        // a category without a group always shows it; the others on hover or when tabbed to
        <Dropdown
          value=""
          options={others}
          onChange={v => onChange(cat.id, 'cashflowGroup', v)}
          placeholder={group ? 'ย้ายกลุ่ม' : 'เลือกกลุ่ม'}
          aria-label={`ย้าย ${cat.name} ไปกลุ่มอื่น`}
          className={`w-[92px] h-7 shrink-0 bg-canvas border-line text-ink-display ${group ? 'opacity-0 group-hover/cat:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100' : ''}`}
        />
      )}
      <span className="w-12 h-7 shrink-0 flex items-center justify-end text-[11px] tabular-nums text-ink-muted" title={count ? `ใช้อยู่ ${count.toLocaleString()} รายการ (นับทุกเดือน)` : undefined}>
        {count === undefined ? '' : count.toLocaleString()}
      </span>
      <span className="h-7 flex items-center">
        <ConfirmDeleteButton
          onConfirm={() => onDelete(cat.id)}
          disabled={!!count}
          tooltip={count ? `ลบไม่ได้ มี ${count.toLocaleString()} รายการใช้หมวดนี้` : 'ลบหมวดหมู่'}
          itemLabel={cat.name}
        />
      </span>
    </div>
  );
});

export default CategoryRow;
