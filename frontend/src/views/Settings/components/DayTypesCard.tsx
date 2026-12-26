import { memo, useMemo } from 'react';
import { CalendarClock } from 'lucide-react';
import ConfirmDeleteButton from '@/components/shared/ConfirmDeleteButton';
import ColorPicker from '@/components/shared/ColorPicker';
import FlipBox from './FlipBox';
import SectionCard from './SectionCard';
import NameInput from './NameInput';
import { DROP_LINE, useDragSort } from '../useDragSort';
import type { DayType } from '@/types';

const DAY_TYPES_ICON = <CalendarClock className="w-4 h-4" />;

export interface DayTypesCardProps {
  dayTypeConfig: DayType[];
  /** calendar days per type; null = not known yet */
  counts: Record<string, number> | null;
  handleAddDayType: () => void;
  handleReorderDayTypes: (ids: string[]) => void;
  handleDayTypeConfigChange: (id: string, field: string, value: unknown) => unknown;
  handleDeleteDayType: (id: string) => void;
}

const DayTypesCard = memo(({ dayTypeConfig, counts, handleAddDayType, handleReorderDayTypes, handleDayTypeConfigChange, handleDeleteDayType }: DayTypesCardProps) => {
  const addAction = useMemo(() => ({ label: 'เพิ่มประเภทวัน', onClick: handleAddDayType }), [handleAddDayType]);
  const sort = useDragSort(dayTypeConfig.map(d => d.id), handleReorderDayTypes);

  return (
    <SectionCard accentColor="neutral" icon={DAY_TYPES_ICON} title="ประเภทวันบนปฏิทิน" badge={dayTypeConfig.length} action={addAction}>
      <FlipBox>
        {dayTypeConfig.map(dt => {
          const days = counts?.[dt.id] ?? 0;
          const blocked = days > 0 ? `ลบไม่ได้ มี ${days.toLocaleString()} วันในปฏิทินใช้อยู่`
            : dt.isDefault || dayTypeConfig.length <= 2 ? 'ลบไม่ได้ ต้องมีอย่างน้อย 2 ประเภท' : null;
          return (
            <div key={dt.id} data-flip-id={dt.id} {...sort.row(dt.id)}
              className={`flex items-start gap-1.5 pl-1 pr-2 py-[3px] border-b border-line/50 last:border-0 hover:bg-surface-hover/40 ${DROP_LINE}`}>
              {sort.grip(dt.id, dt.label)}
              <span className="h-7 flex items-center"><ColorPicker color={dt.color || '#64748B'} label={dt.label} onChange={c => handleDayTypeConfigChange(dt.id, 'color', c)} /></span>
              <NameInput
                value={dt.label}
                label={`ชื่อประเภทวัน ${dt.label}`}
                requiredMessage="ต้องมีชื่อประเภทวัน"
                placeholder="ชื่อประเภทวัน"
                onSave={v => handleDayTypeConfigChange(dt.id, 'label', v)}
                className="font-semibold"
              />
              <span className="h-7 shrink-0 flex items-center text-[11px] tabular-nums text-ink-muted">{counts ? `${days.toLocaleString()} วัน` : ''}</span>
              <span className="h-7 flex items-center">
                <ConfirmDeleteButton onConfirm={() => handleDeleteDayType(dt.id)} disabled={!!blocked} tooltip={blocked ?? 'ลบประเภทวัน'} itemLabel={dt.label} />
              </span>
            </div>
          );
        })}
      </FlipBox>
    </SectionCard>
  );
});

export default DayTypesCard;
