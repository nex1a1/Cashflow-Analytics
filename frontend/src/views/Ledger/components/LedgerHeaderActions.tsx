import React from 'react';
import { LayoutList, TableProperties, PlusCircle } from 'lucide-react';

export interface LedgerHeaderActionsProps {
  viewMode: 'list' | 'horizontal';
  setViewMode: (mode: 'list' | 'horizontal') => void;
  handleOpenAddModal: (date: string, type: string) => void;
}

export const LedgerHeaderActions: React.FC<LedgerHeaderActionsProps> = ({
  viewMode,
  setViewMode,
  handleOpenAddModal
}) => {
  return (
    <div className="flex items-center gap-2 shrink-0 flex-wrap">
      <div className="flex items-center rounded-none border border-line overflow-hidden bg-surface">
        <button
          type="button"
          aria-pressed={viewMode === 'list'}
          onClick={() => setViewMode('list')}
          title="มุมมองรายการ"
          className={`flex items-center gap-1.5 px-3 py-2 text-[11px] font-black uppercase tracking-wider rounded-none font-mono ${
            viewMode === 'list'
              ? 'bg-surface-elevated/50 text-accent-ink font-extrabold'
              : 'bg-surface text-ink-body hover:text-ink-display'
          }`}
        >
          <LayoutList className="w-3.5 h-3.5" />
          <span className="inline">รายการ</span>
        </button>
        <button
          type="button"
          aria-pressed={viewMode === 'horizontal'}
          onClick={() => setViewMode('horizontal')}
          title="มุมมองตารางแนวนอน"
          className={`flex items-center gap-1.5 px-3 py-2 text-[11px] font-black uppercase tracking-wider rounded-none border-l border-line font-mono ${
            viewMode === 'horizontal'
              ? 'bg-surface-elevated/50 text-accent-ink font-extrabold'
              : 'bg-surface text-ink-body hover:text-ink-display'
          }`}
        >
          <TableProperties className="w-3.5 h-3.5" />
          <span className="inline">ตาราง</span>
        </button>
      </div>

      <button
        type="button"
        onClick={() => handleOpenAddModal('', 'income')}
        className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold border border-line bg-surface text-ink-soft hover:bg-surface-hover hover:text-ink-display"
      >
        <PlusCircle className="w-3.5 h-3.5 text-income" />
        <span>เพิ่มรายรับ</span>
      </button>
      <button
        type="button"
        onClick={() => handleOpenAddModal('', 'savings')}
        className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold border border-line bg-surface text-ink-soft hover:bg-surface-hover hover:text-ink-display"
      >
        <PlusCircle className="w-3.5 h-3.5 text-savings" />
        <span>เพิ่มลงทุน/ออม</span>
      </button>
      <button
        type="button"
        onClick={() => handleOpenAddModal('', 'expense')}
        className="flex items-center gap-1.5 px-4 py-2 text-xs font-bold bg-accent text-on-accent hover:bg-accent-active"
      >
        <PlusCircle className="w-3.5 h-3.5" />
        <span>เพิ่มรายจ่าย</span>
      </button>
    </div>
  );
};

export default LedgerHeaderActions;
