// src/views/Dashboard/components/CashflowTable/FilterToolbar.tsx
import { FileSpreadsheet, RotateCcw } from 'lucide-react';
import { FilterToolbarProps } from './types';
import { PanelTitle } from '@/components/shared/panelParts';

/** Table title, plus the way back once months, groups or categories have been left out by clicking them. */
export function FilterToolbar({ resetFilters, totalExcludedCount }: FilterToolbarProps) {
  return (
    <div className="px-4 py-2 min-h-11 border-b flex items-center justify-between gap-2 bg-surface/80 border-line">
      <div className="flex items-center gap-2"><PanelTitle icon={FileSpreadsheet} title="ตารางสรุปกระแสเงินสด" /></div>
      {totalExcludedCount > 0 && (
        <button
          onClick={resetFilters}
          className="px-2.5 py-1 text-[11px] font-bold rounded-none border border-line bg-surface-hover text-ink-soft hover:text-white hover:bg-surface-elevated transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          title="นำทุกเดือน กลุ่ม และหมวดที่ยกเว้นไว้กลับมารวมคำนวณ"
        >
          <RotateCcw className="w-3 h-3" />
          <span>ล้างที่ยกเว้นไว้ ({totalExcludedCount})</span>
        </button>
      )}
    </div>
  );
}
