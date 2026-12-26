import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Minus, TrendingUp, ChevronLeft, ChevronRight, ChevronFirst, ChevronLast } from 'lucide-react';
import EditableInput from '../../../../components/ui/EditableInput';
import AmountEditableInput from './AmountEditableInput';
import ConfirmDeleteButton from '@/components/shared/ConfirmDeleteButton';
import { getThaiDayInfo, formatThaiDateShort, formatThaiDayMonth, formatBaht } from '../../../../utils/formatters';
import { TransactionDisplay, Category, CashflowGroup } from '../../../../types';
import CategorySelect from '../../../../components/shared/CategorySelect';
import AllocationSelect, { SegmentedToggle } from '@/components/shared/AllocationSelect';
import { usePortfolio } from '@/context/PortfolioContext';
import { readable, TOKENS } from '@/constants/theme';
import { useFlipList } from '@/hooks/useFlipList';
import useToday from '@/hooks/useToday';
import { applyDateMove, DateMove } from '@/utils/moveDate';
import MoveDateEditor from './MoveDateEditor';

// Clicks on these belong to the control, not to row selection
const INTERACTIVE = 'input, button, select, textarea, a, [role="listbox"], [role="option"], [role="dialog"], [role="menu"]';

// Income and investing share the same green, so the icon carries the meaning: + เข้า, − ออก, กราฟ = ลงทุน.
const ADD_BUTTONS = [
  { type: 'income' as const, label: 'เพิ่มรายรับ', Icon: Plus, cls: 'text-income hover:bg-income/15' },
  { type: 'expense' as const, label: 'เพิ่มรายจ่าย', Icon: Minus, cls: 'text-expense hover:bg-expense/15' },
  { type: 'savings' as const, label: 'เพิ่มลงทุน/ออม', Icon: TrendingUp, cls: 'text-savings hover:bg-savings/15' },
];

function AddRowButtons({ date, onAdd }: { date: string; onAdd: (date: string, type: 'income' | 'expense' | 'savings') => void }) {
  return (
    <div className="flex items-center gap-px bg-line opacity-0 group-hover:opacity-100 focus-within:opacity-100 shrink-0">
      {ADD_BUTTONS.map(({ type, label, Icon, cls }) => (
        <button key={type} type="button" onClick={() => onAdd(date, type)} title={`${label} (${date})`} aria-label={label}
          className={`w-5 h-5 flex items-center justify-center bg-surface rounded-none ${cls}`}>
          <Icon className="w-3.5 h-3.5" strokeWidth={2.5} />
        </button>
      ))}
    </div>
  );
}

const TRADE_OPTIONS = [
  { id: 'buy' as const, label: 'ซื้อ', desc: 'ซื้อ · เงินออกไปลงทุน', color: TOKENS.savings },
  { id: 'sell' as const, label: 'ขาย', desc: 'ขาย · เงินกลับเข้ามา', color: TOKENS.info },
];

interface SortConfig {
  key: string;
  direction: 'asc' | 'desc';
}

interface SortHeaderProps {
  label: string;
  sortKey: string;
  className?: string;
  align?: 'left' | 'right' | 'center';
  sortConfig: SortConfig;
  handleSort: (key: string) => void;
}

const SortHeader: React.FC<SortHeaderProps> = ({ label, sortKey, className = '', align = 'left', sortConfig, handleSort }) => {
  const isActive = sortConfig.key === sortKey;
  return (
    <th className={`p-0 ${className}`} aria-sort={isActive ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : undefined}>
      <button
        type="button"
        onClick={() => handleSort(sortKey)}
        title={`เรียงตาม${label}`}
        className={`w-full px-4 py-2.5 inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none hover:bg-surface-hover hover:text-ink-display ${isActive ? 'text-ink-display' : 'text-ink-body'} ${align === 'right' ? 'flex-row-reverse' : ''}`}
      >
        {label}
        <span aria-hidden className="flex flex-col text-[11px] leading-[0.55] text-ink-muted">
          <span className={isActive && sortConfig.direction === 'asc' ? 'text-accent-ink' : ''}>▲</span>
          <span className={isActive && sortConfig.direction === 'desc' ? 'text-accent-ink' : ''}>▼</span>
        </span>
      </button>
    </th>
  );
};

interface LedgerTableProps {
  currentData: TransactionDisplay[];
  sortedTransactions: TransactionDisplay[];
  categories: Category[];
  cashflowGroups?: CashflowGroup[];
  sortConfig: SortConfig;
  handleSort: (key: string) => void;
  isDateSorted: boolean;
  handleUpdateTransaction: (id: string, field: string, value: any) => Promise<boolean> | void;
  handleDeleteTransaction: (id: string) => void;
  handleMoveTransactions?: (moves: { id: string; date: string }[]) => Promise<boolean> | void;
  handleOpenAddModal: (date: string, type: string) => void;
  pageInc: number;
  pageExp: number;
  formatMoney: (val: number | string) => string;
  currentPage: number;
  totalPages: number;
  setCurrentPage: (updater: number | ((prev: number) => number)) => void;
}

export default function LedgerTable({
  currentData, sortedTransactions, categories, cashflowGroups = [],
  sortConfig, handleSort, isDateSorted,
  handleUpdateTransaction, handleDeleteTransaction, handleMoveTransactions, handleOpenAddModal,
  pageInc, pageExp, formatMoney,
  currentPage, totalPages, setCurrentPage
}: LedgerTableProps) {
  const [pageInput, setPageInput] = useState(String(currentPage));
  const { portfolio } = usePortfolio();
  const today = useToday();
  const assetNames = useMemo(
    () => Object.fromEntries((portfolio?.assets ?? []).map(a => [a.id, a.name])) as Record<string, string>,
    [portfolio],
  );
  // Rows slide / rise in after search, filters, sorting, paging, add and delete.
  const bodyRef = useRef<HTMLTableSectionElement>(null);
  useFlipList(bodyRef);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // ── Move to another day: click the date; Ctrl/Shift+click rows to move several together ──
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  // rows filtered away or moved out of the period drop out of the selection by themselves
  const selected = useMemo(
    () => new Set(sortedTransactions.filter(t => picked.has(t.id)).map(t => t.id)),
    [sortedTransactions, picked],
  );
  const clearSelection = () => { setPicked(new Set()); setAnchorId(null); };

  useEffect(() => {
    if (selected.size === 0 || editingId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) { setPicked(new Set()); setAnchorId(null); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [selected.size, editingId]);

  const handleRowClick = (e: React.MouseEvent, id: string) => {
    const modifier = e.ctrlKey || e.metaKey || e.shiftKey;
    if ((e.target as HTMLElement).closest(INTERACTIVE) && !(modifier && (e.target as HTMLElement).closest('[data-date-trigger]'))) return;
    if (e.shiftKey && anchorId) {
      const ids = sortedTransactions.map(t => t.id);
      const [a, b] = [ids.indexOf(anchorId), ids.indexOf(id)].sort((x, y) => x - y);
      if (a < 0) return;
      setPicked(prev => new Set([...prev, ...ids.slice(a, b + 1)]));
    } else if (e.ctrlKey || e.metaKey || e.shiftKey) {
      setPicked(prev => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
      });
      setAnchorId(id);
    } else if (selected.size > 0) {
      clearSelection();
    }
  };

  const submitMove = async (move: DateMove, row: TransactionDisplay) => {
    const rows = selected.has(row.id) ? sortedTransactions.filter(t => selected.has(t.id)) : [row];
    setEditingId(null);
    const ok = await handleMoveTransactions?.(rows.map(t => ({ id: t.id, date: applyDateMove(move, t.date) })));
    if (ok !== false && rows.length > 1) clearSelection();
  };

  const dateTrigger = (item: TransactionDisplay, children: React.ReactNode) => !handleMoveTransactions ? (
    <span title={item.date}>{children}</span>
  ) : (
    <button
      type="button"
      data-date-trigger
      onClick={e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return; // selection, handled by the row
        setEditingId(item.id);
      }}
      title={`${item.date} · คลิกเพื่อย้ายวันที่ (Ctrl/Shift+คลิกแถวเพื่อเลือกหลายรายการ)`}
      // hover takes the day-of-week colour, same as the day badge beside it
      style={{ '--day-ink': readable(getThaiDayInfo(item.date)?.color ?? TOKENS['accent-ink']) } as React.CSSProperties}
      className="group/date rounded-none hover:underline decoration-dotted decoration-(--day-ink) underline-offset-2"
    >
      {children}
    </button>
  );

  const handlePageSubmit = () => {
    let p = Number.parseInt(pageInput, 10);
    if (Number.isNaN(p) || p < 1) p = 1;
    if (p > totalPages) p = totalPages;
    setCurrentPage(p);
    setPageInput(String(p));
  };

  const pager = (
        <div className="inline-flex items-center border border-line bg-surface divide-x divide-line select-none">
          {/* Jump to First Page (|<) */}
          <button
            onClick={() => setCurrentPage(1)}
            disabled={currentPage <= 1}
            className={`flex items-center justify-center h-7 px-2 text-[11px] font-black font-mono transition-none ${
              currentPage <= 1
                ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
            }`}
            title="หน้าแรกสุด (หน้า 1)"
          >
            <ChevronFirst className="w-3.5 h-3.5" />
          </button>

          {/* Jump -10 (Only if totalPages > 10) */}
          {totalPages > 10 && (
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 10, 1))}
              disabled={currentPage <= 1}
              className={`flex items-center justify-center h-7 px-2 text-[11px] font-black font-mono tracking-tighter transition-none ${
                currentPage <= 1
                  ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                  : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
              }`}
              title={`ถอยหลัง 10 หน้า (ไปหน้า ${Math.max(currentPage - 10, 1)})`}
            >
              -10
            </button>
          )}

          {/* Jump -5 (Only if totalPages > 5) */}
          {totalPages > 5 && (
            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 5, 1))}
              disabled={currentPage <= 1}
              className={`flex items-center justify-center h-7 px-2 text-[11px] font-black font-mono tracking-tighter transition-none ${
                currentPage <= 1
                  ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                  : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
              }`}
              title={`ถอยหลัง 5 หน้า (ไปหน้า ${Math.max(currentPage - 5, 1)})`}
            >
              -5
            </button>
          )}

          {/* Previous Page (< ก่อนหน้า) */}
          <button
            onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
            disabled={currentPage <= 1}
            className={`flex items-center justify-center gap-1 w-[90px] h-7 px-2.5 text-[11px] font-black font-mono uppercase tracking-wider transition-none ${
              currentPage <= 1
                ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
            }`}
            title={`หน้าก่อนหน้า (ไปหน้า ${Math.max(currentPage - 1, 1)})`}
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">ก่อนหน้า</span>
          </button>
          
          {/* Direct Page Input Box */}
          <div 
            className="flex items-center h-7 gap-1.5 px-2.5 bg-canvas text-[11px] font-black font-mono tabular-nums text-ink-soft"
            title="หน้าปัจจุบัน / ทั้งหมด — คลิกเพื่อพิมพ์เลขหน้า แล้วกด Enter (หรือใช้ลูกศรขึ้น/ลง)"
          >
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              aria-label="เลขหน้า"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onClick={(e: React.MouseEvent<HTMLInputElement>) => (e.target as HTMLInputElement).select()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  handlePageSubmit();
                  e.currentTarget.blur();
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setCurrentPage(prev => Math.min(prev + 1, totalPages));
                } else if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setCurrentPage(prev => Math.max(prev - 1, 1));
                }
              }}
              onBlur={handlePageSubmit}
              className="w-7 text-center bg-surface-hover text-ink-display font-black border border-line focus:border-accent-ink focus:ring-1 focus:ring-accent/50 rounded-none text-[11px] py-0.5 outline-hidden leading-none select-all transition-colors"
            />
            <span className="text-ink-muted font-normal select-none">/</span>
            <span className="w-7 text-center text-ink-body font-extrabold select-none">{totalPages}</span>
          </div>

          {/* Next Page (ถัดไป >) */}
          <button
            onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
            disabled={currentPage >= totalPages}
            className={`flex items-center justify-center gap-1 w-[90px] h-7 px-2.5 text-[11px] font-black font-mono uppercase tracking-wider transition-none ${
              currentPage >= totalPages
                ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
            }`}
            title={`หน้าถัดไป (ไปหน้า ${Math.min(currentPage + 1, totalPages)})`}
          >
            <span className="hidden sm:inline">ถัดไป</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>

          {/* Jump +5 (Only if totalPages > 5) */}
          {totalPages > 5 && (
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 5, totalPages))}
              disabled={currentPage >= totalPages}
              className={`flex items-center justify-center h-7 px-2 text-[11px] font-black font-mono tracking-tighter transition-none ${
                currentPage >= totalPages
                  ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                  : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
              }`}
              title={`ข้ามไปข้างหน้า 5 หน้า (ไปหน้า ${Math.min(currentPage + 5, totalPages)})`}
            >
              +5
            </button>
          )}

          {/* Jump +10 (Only if totalPages > 10) */}
          {totalPages > 10 && (
            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 10, totalPages))}
              disabled={currentPage >= totalPages}
              className={`flex items-center justify-center h-7 px-2 text-[11px] font-black font-mono tracking-tighter transition-none ${
                currentPage >= totalPages
                  ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                  : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
              }`}
              title={`ข้ามไปข้างหน้า 10 หน้า (ไปหน้า ${Math.min(currentPage + 10, totalPages)})`}
            >
              +10
            </button>
          )}

          {/* Jump to Last Page (>|) */}
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={currentPage >= totalPages}
            className={`flex items-center justify-center h-7 px-2 text-[11px] font-black font-mono transition-none ${
              currentPage >= totalPages
                ? 'opacity-20 cursor-not-allowed pointer-events-none text-ink-muted'
                : 'text-ink-soft hover:bg-surface-elevated hover:text-ink-display active:bg-surface-elevated cursor-pointer'
            }`}
            title={`หน้าสุดท้าย (หน้า ${totalPages})`}
          >
            <ChevronLast className="w-3.5 h-3.5" />
          </button>
        </div>
  );

  return (
    <div className="flex flex-col w-full">
      {/* no overflow here: a scroll box would stop the header row sticking to the page */}
      <div className="relative">
        <table className="w-full text-left text-sm border-collapse whitespace-nowrap min-w-[780px] bg-canvas">
          <thead className="sticky top-0 z-40 bg-surface shadow-[0_1px_0_rgb(var(--line-strong))]">
            <tr>
              <SortHeader 
                label="วันเดือนปี" 
                sortKey="date" 
                className="sticky left-0 z-30 bg-surface border-r border-line/60 w-[155px] min-w-[155px]" 
                sortConfig={sortConfig}
                handleSort={handleSort}
              />
              <SortHeader label="หมวดหมู่" sortKey="category" className="w-[230px]" sortConfig={sortConfig} handleSort={handleSort} />
              <th className="px-3 py-2.5 font-bold w-[107px] text-center text-xs text-ink-body">ประเภท</th>
              <th className="px-4 py-2.5 font-bold text-xs text-ink-body">รายละเอียด</th>
              <SortHeader label="จำนวนเงิน" sortKey="amount" className="w-[140px]" align="right" sortConfig={sortConfig} handleSort={handleSort} />
              <th className="sticky right-0 z-30 bg-surface border-l border-line/60 w-12 text-center" />
            </tr>
          </thead>
          <tbody ref={bodyRef}>
            {currentData.map((item, index, arr) => {
              const isNewDate  = !isDateSorted || index === 0 || item.date !== arr[index - 1].date;
              const catObj     = categories.find(c => c.id === item.category_id) || categories.find(c => c.name === item.category);
              const isInc      = catObj?.type === 'income' || item.group_type === 'income';
              const isSav      = !isInc && (catObj?.type === 'savings' || item.group_type === 'savings');
              const isSell     = isSav && item.amount < 0; // ขาย = เงินกลับเข้ามา (ยอดติดลบ)
              const isDateBoundary = isDateSorted && isNewDate && index > 0;
              const dayInfo = isNewDate ? getThaiDayInfo(item.date) : null;
              
              const aType = item.allocation_type || (isInc ? 'savings' : 'want');
              const isPicked = selected.has(item.id);
              const isEditing = editingId === item.id;

              return (
                <tr
                  key={item.id}
                  data-flip-id={item.id}
                  aria-selected={selected.size > 0 ? isPicked : undefined}
                  onMouseDown={e => { if ((e.shiftKey || e.ctrlKey || e.metaKey) && !(e.target as HTMLElement).closest('input, textarea')) e.preventDefault(); }}
                  onClick={e => handleRowClick(e, item.id)}
                  className={`group border-b border-line/30 ${isPicked ? 'bg-accent/10' : 'hover:bg-surface-elevated/10'} ${
                    isDateBoundary ? 'border-t border-t-line-strong' : ''
                  }`}
                >
                  {/* Sticky Date Column */}
                  <td className={`sticky left-0 ${isEditing ? 'z-30' : 'z-10'} border-r border-line/40 align-middle shadow-[2px_0_5px_rgb(0_0_0/calc(0.12*var(--shadow-k)))] px-3 py-1 ${isPicked ? 'bg-surface-elevated' : 'group-hover:bg-surface-hover bg-canvas'}`}>
                    {isPicked && <span className="absolute left-0 inset-y-0 w-0.5 bg-accent" aria-hidden="true" />}
                    {isEditing && (
                      <MoveDateEditor
                        fromDate={item.date}
                        count={isPicked ? selected.size : 1}
                        onSubmit={move => submitMove(move, item)}
                        onCancel={() => setEditingId(null)}
                      />
                    )}
                    {isNewDate ? (
                      <div className="flex items-center justify-between gap-1.5 w-full">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-5 flex items-center justify-center shrink-0">
                            {dayInfo && (
                              <span 
                                className="w-full h-full inline-flex items-center justify-center text-[11px] font-black border select-none tabular-nums leading-none tracking-tight rounded-sm day-badge-pill" 
                                style={{
                                  color: readable(dayInfo.color),
                                  backgroundColor: dayInfo.bg,
                                  borderColor: dayInfo.border,
                                  borderRadius: '4px'
                                }}
                                title={dayInfo.fullName}
                              >
                                {dayInfo.label}
                              </span>
                            )}
                          </div>
                          {dateTrigger(item,
                            <span className="text-xs font-black tabular-nums text-ink-display group-hover/date:text-(--day-ink) font-mono tracking-tight">
                              {formatThaiDateShort(item.date)}
                            </span>
                          )}
                          {item.date > today && <span className="text-[11px] text-ink-muted" title="ลงล่วงหน้า ยังไม่ถึงวันที่">แผน</span>}
                        </div>
                        <AddRowButtons date={item.date} onAdd={handleOpenAddModal} />
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-1.5 w-full">
                        <div className="flex items-center gap-2 min-w-0">
                          {/* same day as the row above: its date again, quieter, under the first one */}
                          <span className="w-7 shrink-0" />
                          {dateTrigger(item,
                            <span className="text-xs tabular-nums text-ink-muted group-hover/date:text-(--day-ink) font-mono tracking-tight">
                              {formatThaiDayMonth(item.date)}
                            </span>
                          )}
                        </div>
                        <AddRowButtons date={item.date} onAdd={handleOpenAddModal} />
                      </div>
                    )}
                  </td>

                  {/* Compact Single-Line Category Pill (with Inline Group Breadcrumb) */}
                  <td className="px-3 py-1 align-middle">
                    <CategorySelect
                      value={item.category_id || ''}
                      onChange={(catId) => handleUpdateTransaction(item.id, 'category_id', catId)}
                      categories={categories}
                      cashflowGroups={cashflowGroups}
                      type={isInc ? 'income' : isSav ? 'savings' : 'expense'}
                      variant="pill"
                      size="sm"
                    />
                  </td>
                  
                  <td className="px-2 py-1 align-middle text-center w-[95px] min-w-[95px] max-w-[95px]">
                    {isSav ? (
                      <div title={`${item.asset_id && assetNames[item.asset_id] ? assetNames[item.asset_id] : 'ออมทั่วไป'}${item.units ? ` · ${item.units} หน่วย` : ''}`}>
                        <SegmentedToggle
                          options={TRADE_OPTIONS}
                          value={isSell ? 'sell' : 'buy'}
                          onChange={() => handleUpdateTransaction(item.id, 'amount', -item.amount)}
                          label="ซื้อหรือขาย"
                        />
                      </div>
                    ) : !isInc ? (
                      <AllocationSelect  
                        value={aType} 
                        onChange={val => handleUpdateTransaction(item.id, 'allocation_type', val)}
                      />
                    ) : (
                      <span className="inline-flex items-center justify-center px-2 py-1 text-[11px] font-black opacity-20 text-ink-muted">
                        —
                      </span>
                    )}
                  </td>
                  
                  <td className="px-3 py-1 group/input relative align-middle">
                    <Pencil className="w-3 h-3 absolute left-5 top-1/2 -translate-y-1/2 opacity-0 group-hover/input:opacity-50 pointer-events-none z-10 text-ink-muted" />
                    <EditableInput initialValue={item.description} onSave={val => handleUpdateTransaction(item.id, 'description', val)} className="w-full border tint-border [--tint-border-color:transparent] hover:[--tint-border-color:rgb(var(--line-strong))] focus:[--tint-border-color:rgb(var(--accent-ink))] outline-hidden py-0 leading-6 px-2 pl-7 text-xs font-semibold text-ink-display" placeholder="รายละเอียด..." />
                  </td>
                  
                  <td className="px-3 py-1 relative align-middle">
                    <AmountEditableInput
                      initialValue={item.amount === 0 ? '' : Math.abs(item.amount)}
                      isInc={isInc}
                      tone={isSav ? (isSell ? 'info' : 'savings') : undefined}
                      onSave={val => handleUpdateTransaction(item.id, 'amount', isSell ? -val : val)}
                      placeholder="0.00"
                    />
                  </td>
                  
                  {/* Sticky Actions Column */}
                  <td className={`sticky right-0 z-10 border-l border-line/40 align-middle text-center shadow-[-2px_0_5px_rgb(0_0_0/calc(0.12*var(--shadow-k)))] px-2 py-1 group-hover:bg-surface-hover bg-canvas`}>
                    <ConfirmDeleteButton onConfirm={() => handleDeleteTransaction(item.id)} revealOnHover tooltip="ลบรายการ" itemLabel={item.description || item.category} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Master Footer Bar (Dedicated Bottom Line) */}
      <div className="flex items-center justify-between px-4 py-3 border-t z-30 bg-surface border-line/60">
        {/* Left: Record Count */}
        <div className="text-[11px] font-black uppercase tracking-widest text-ink-body font-mono">
          หน้า {currentPage} • แสดง {currentData.length} จาก {sortedTransactions.length} รายการ
          {selected.size > 0 && (
            <span className="text-accent-ink"> • เลือก {selected.size} · คลิกวันที่เพื่อย้าย · Esc ยกเลิก</span>
          )}
        </div>

        {pager}

        {/* Right: Page Totals */}
        <div className="flex items-center gap-6">
          <div className="flex flex-col items-end">
            <span className="text-[11px] font-black uppercase tracking-wider text-ink-body font-mono">รายรับหน้านี้</span>
            <span className="text-xs font-black tabular-nums text-income font-mono">{formatBaht(pageInc)}</span>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-[11px] font-black uppercase tracking-wider text-ink-body font-mono">รายจ่ายหน้านี้</span>
            <span className="text-xs font-black tabular-nums text-expense font-mono">{formatBaht(pageExp)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
