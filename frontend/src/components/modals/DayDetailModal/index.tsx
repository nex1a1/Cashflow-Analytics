import { useState, useMemo, useEffect, useRef } from 'react';
import { AlertTriangle, X, ChevronLeft, ChevronRight, Calendar, ChevronDown, Tag, ArrowDownWideNarrow } from 'lucide-react';
import { hexToRgb, THAI_MONTHS, getThaiDayInfo, formatBaht } from '../../../utils/formatters';
import DailyForm, { DailyFormValues } from './DailyForm';
import DayNoteField from './DayNoteField';
import QuickSuggest from './QuickSuggest';
import RecurringSection from '../../shared/RecurringSection';
import { RecurringRow } from '@/utils/recurring';
import TransactionList from './TransactionList';
import { rowCategory, rowType } from './dayRows';
import DatePicker from '../../ui/DatePicker';
import { Category, CashflowGroup, DayNote, DayType, FrequentItem, TransactionDisplay, TransactionPayload } from '../../../types';
import { resolveDefaultDayTypeId } from '@/utils/dayTypes';
import { stepDate } from '@/utils/datePickerHelpers';
import DayTypeSelect from '@/components/shared/DayTypeSelect';
import { signedTradeAmount } from '@/utils/portfolioHelpers';

import { tc, readable } from '@/constants/theme';
import { STORAGE_KEYS } from '@/constants/storageKeys';
import { suggestionKey, type EntrySuggestion } from '@/components/shared/QuickSuggest';
import type { ExternalFormControls } from '@/components/shared/entryForm';
import { useConfirmTimeout } from '@/hooks/useConfirmTimeout';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import useToday from '@/hooks/useToday';

export interface DayDetailModalProps {
  dateStr: string;
  transactions?: TransactionDisplay[];
  categories?: Category[];
  cashflowGroups?: CashflowGroup[];
  onClose: () => void;
  onSave: (tx: TransactionPayload) => Promise<void> | void;
  /** May return a promise: the deleted row stays faded out until it settles. */
  onDelete: (id: string) => unknown;
  dayTypes?: Record<string, string>;
  dayTypeConfig?: DayType[];
  frequentItems?: FrequentItem[];
  onDateChange?: (newDateStr: string) => void;
  handleDayTypeChange?: (dateStr: string, val: string) => void;
  dayNotes?: Record<string, DayNote>;
  /** ไม่ส่งมา = ดูโน้ตได้อย่างเดียว */
  handleDayNoteChange?: (dateStr: string, text: string, icon: string) => Promise<boolean>;
}

const NO_NOTE: DayNote = { text: '', icon: '' };
const PILL = 'text-[11px] font-bold px-2 py-0.5 rounded-pill border flex items-center gap-1';
/** Something typed that would be lost (type and category alone are not) */
const hasEntry = (v?: DailyFormValues) => !!v && (!!v.description?.trim() || Number(v.amount) > 0 || Number(v.units) > 0);
const PLAN_TONE = 'bg-transparent text-ink-body border-line-strong';

/** What the form holds, as one comparable string (an empty amount is NaN or '' depending on whether it was touched) */
const formSnapshot = (v: DailyFormValues) =>
  JSON.stringify([v.type, v.categoryId, v.description?.trim() || '', Number(v.amount) || 0, v.allocation_type ?? null, v.assetId || '', v.side ?? 'buy', Number(v.units) || 0]);

export default function DayDetailModal({ 
  dateStr, 
  transactions = [], 
  categories = [], 
  cashflowGroups = [], 
  onClose, 
  onSave, 
  onDelete, 
  dayTypes = {}, 
  dayTypeConfig = [], 
  frequentItems = [],
  onDateChange,
  handleDayTypeChange,
  dayNotes = {},
  handleDayNoteChange
}: DayDetailModalProps) {
  const trapRef = useFocusTrap<HTMLDivElement>();
  
  const [activeDateStr, setActiveDateStr] = useState(dateStr);

  useEffect(() => {
    setActiveDateStr(dateStr);
  }, [dateStr]);

  const isPlan = activeDateStr > useToday();

  // Editing swaps the form's content for the row's; whatever was being typed waits in `draft` and comes back after.
  const [editing, setEditing] = useState<{ tx: TransactionDisplay; values: DailyFormValues } | null>(null);
  const [draft, setDraft] = useState<DailyFormValues | undefined>();
  const formMethodsRef = useRef<ExternalFormControls | null>(null);
  // Leaving unsaved input takes the same action twice; the first one only warns (Esc must reach our own handler)
  const { confirming: warnUnsaved, trigger: confirmLeave, cancel: cancelLeave } = useConfirmTimeout(4000, { escCancels: false });

  const hasUnsaved = () => {
    const v = formMethodsRef.current?.watch() as DailyFormValues | undefined;
    if (!v) return false;
    if (editing) return formSnapshot(v) !== formSnapshot(editing.values) || hasEntry(draft);
    return hasEntry(v);
  };
  const editChanged = () => {
    const v = formMethodsRef.current?.watch() as DailyFormValues | undefined;
    return !!editing && !!v && formSnapshot(v) !== formSnapshot(editing.values);
  };
  const guard = (unsaved: boolean, action: () => void) => {
    if (unsaved) confirmLeave(action);
    else { cancelLeave(); action(); }
  };
  const stopEditing = () => { cancelLeave(); setEditing(null); };
  const requestClose = () => guard(hasUnsaved(), onClose);

  // The typed draft follows to the new day; an edit belongs to its own day, so it ends here
  const handleDateChange = (newDateStr: string) => {
    if (!newDateStr || newDateStr === activeDateStr) return;
    guard(editChanged(), () => {
      setEditing(null);
      setActiveDateStr(newDateStr);
      onDateChange?.(newDateStr);
    });
  };

  const handleStepDay = (step: -1 | 1) => {
    const nextDateStr = stepDate(activeDateStr, step);
    handleDateChange(nextDateStr);
  };

  const [yyyyStr, mmStr, ddStr] = (activeDateStr || '').split('-');
  const d = Number.parseInt(ddStr, 10);
  const m = Number.parseInt(mmStr, 10);
  const y = Number.parseInt(yyyyStr, 10);
  const dateObj = new Date(y, m - 1, d);
  const dayOfWeek = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'][dateObj.getDay()];
  const displayDate = `${d} ${THAI_MONTHS[m - 1] || ''} ${y}`;
  const thaiDay = getThaiDayInfo(activeDateStr);

  const isWeekend = dateObj.getDay() === 0 || dateObj.getDay() === 6;
  const defaultTypeId = resolveDefaultDayTypeId(dayTypeConfig, isWeekend);
  const dayTypeId = dayTypes[activeDateStr] || defaultTypeId;
  const currentDayType = dayTypeId ? dayTypeConfig.find(dt => dt.id === dayTypeId) : null;

  const defaultExpenseCatId = categories.find(c => c.type === 'expense')?.id || '';

  const [localItems, setLocalItems]           = useState<TransactionDisplay[]>([]);
  const [isSaving, setIsSaving]               = useState(false);
  const [suggCatFilter, setSuggCatFilter]     = useState<string | string[]>('ALL');
  const [currentFormType, setCurrentFormType] = useState('expense');
  const [sortBy, setSortByState] = useState<'category' | 'amount'>(() => {
    try { return localStorage.getItem(STORAGE_KEYS.DAY_SORT) === 'amount' ? 'amount' : 'category'; } catch { return 'category'; }
  });
  const setSortBy = (v: 'category' | 'amount') => {
    setSortByState(v);
    try { localStorage.setItem(STORAGE_KEYS.DAY_SORT, v); } catch { /* not saved: fine */ }
  };

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // one layer at a time: an open edit goes first, then the modal
      if (editing) guard(editChanged(), stopEditing);
      else requestClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  });

  const groupMap = useMemo(() => {
    return cashflowGroups.reduce<Record<string, CashflowGroup>>((acc, g) => {
      acc[g.id] = g;
      return acc;
    }, {});
  }, [cashflowGroups]);

  const catMap = useMemo(() => {
    return categories.reduce<Record<string, Category & { _group?: CashflowGroup }>>((acc, c) => { 
      const group = c.cashflowGroup || c.cashflow_group_id ? groupMap[c.cashflowGroup || c.cashflow_group_id || ''] : undefined;
      acc[c.id] = { ...c, _group: group }; 
      acc[c.name] = { ...c, _group: group }; // Fallback
      return acc; 
    }, {});
  }, [categories, groupMap]);

  const dayTx = useMemo(() => {
    const txIds = new Set(transactions.map(t => t.id));
    const pendingItems = localItems.filter(i => !txIds.has(i.id) && i.date === activeDateStr);
    const combined = [...transactions.filter(t => t.date === activeDateStr), ...pendingItems];
    
    // Sankey-Style Logic Sorting
    return combined.sort((a, b) => {
      const catA = rowCategory(a, catMap);
      const catB = rowCategory(b, catMap);

      // 1. Sort by Type (Income -> Expense -> Savings)
      const typeOrder: Record<string, number> = { income: 0, expense: 1, savings: 2 };
      const typeA = typeOrder[rowType(a, catMap)];
      const typeB = typeOrder[rowType(b, catMap)];
      if (typeA !== typeB) return typeA - typeB;

      // 2. Sort by Group order_index
      const groupIdxA = catA?._group?.order_index ?? 999;
      const groupIdxB = catB?._group?.order_index ?? 999;
      if (groupIdxA !== groupIdxB) return groupIdxA - groupIdxB;

      // 3. Sort by Category order_index
      const catIdxA = catA?.order_index ?? 999;
      const catIdxB = catB?.order_index ?? 999;
      if (catIdxA !== catIdxB) return catIdxA - catIdxB;

      // 4. Sort by Amount (Descending)
      const amtA = Number.parseFloat(String(a.amount)) || 0;
      const amtB = Number.parseFloat(String(b.amount)) || 0;
      if (amtB !== amtA) return amtB - amtA;

      // 5. Fallback to ID for stability
      return String(a.id).localeCompare(String(b.id));
    });
  }, [transactions, localItems, activeDateStr, catMap]);

  // รายการประจำนับแถวที่ระบบโหลดไว้แล้ว + ที่เพิ่งกดบันทึก (ยังรอ API) ว่า "ลงแล้ว"
  const knownRows = useMemo<RecurringRow[]>(() => [...transactions, ...localItems], [transactions, localItems]);

  const expenses   = dayTx.filter(t => rowType(t, catMap) === 'expense');
  const income     = dayTx.filter(t => rowType(t, catMap) === 'income');
  const savings    = dayTx.filter(t => rowType(t, catMap) === 'savings');
  /** Suggestions already on this day are dimmed in the list */
  const recordedKeys = new Set(dayTx.map(t => suggestionKey(rowCategory(t, catMap)?.id ?? t.category_id ?? '', t.description)));
  const totalExp   = expenses.reduce((s, t) => s + (Number.parseFloat(String(t.amount)) || 0), 0);
  const totalInc   = income.reduce((s, t) => s + (Number.parseFloat(String(t.amount)) || 0), 0);
  const netSavings = savings.reduce((s, t) => s + (Number.parseFloat(String(t.amount)) || 0), 0); // ขาย = ลบ
  const net        = totalInc - totalExp; // money invested is still money left, same as the Calendar

  const applySuggestion = (s: EntrySuggestion) => {
    if (formMethodsRef.current) {
      const { setValue, setFocus } = formMethodsRef.current;
      setValue('categoryId', s.categoryId, { skipAllocationDefault: !!s.allocation_type });
      setValue('description', s.description || '');
      setValue('amount', Number(s.amount), { shouldValidate: true });
      if (s.allocation_type) {
        setValue('allocation_type', s.allocation_type);
      }
      setTimeout(() => setFocus('amount'), 10);
    }
  };

  const startEdit = (tx: TransactionDisplay) => {
    if (editing?.tx.id === tx.id || isSaving) return;
    guard(editChanged(), () => {
      if (!editing) setDraft({ ...formMethodsRef.current?.watch() } as DailyFormValues);
      const cat = rowCategory(tx, catMap);
      const amount = Number.parseFloat(String(tx.amount)) || 0;
      setEditing({
        tx,
        values: {
          type: rowType(tx, catMap),
          categoryId: cat?.id || '',
          description: tx.description || '',
          amount: Math.abs(amount),
          allocation_type: tx.allocation_type ?? cat?.allocation_type ?? null,
          assetId: tx.asset_id || '',
          side: amount < 0 ? 'sell' : 'buy',
          units: tx.units ? String(tx.units) : '',
        },
      });
    });
  };

  const handleSave = async (data: DailyFormValues) => {
    setIsSaving(true);
    cancelLeave();

    const catObj = catMap[data.categoryId];
    const targetCatName = catObj?.name || 'อื่นๆ';
    const isSav = data.type === 'savings';
    const newItem = {
      id: editing?.tx.id ?? crypto.randomUUID(), // the API saves by id, so the same id updates the row
      date: editing?.tx.date ?? activeDateStr,
      category: targetCatName,
      category_id: data.categoryId, 
      description: data.description || targetCatName, 
      // หมวดลงทุน/ออม: ขาย = ยอดติดลบ (เงินกลับเข้ามา)
      amount: isSav ? signedTradeAmount(data.side ?? 'buy', data.amount) : data.amount,
      asset_id: isSav && data.assetId ? data.assetId : null,
      units: isSav && data.assetId ? Number(data.units) : null,
      allocation_type: data.allocation_type,
      dayNote: '',
      created_at: new Date().toISOString()
    };

    if (!editing) setLocalItems(prev => [...prev, { ...newItem, _catObj: catObj }]);

    try {
      await onSave(newItem);
      if (editing) setEditing(null);
      setLocalItems(prev => prev.filter(i => i.id !== newItem.id));
      return true;
    } catch (err) {
      // The form keeps its values and shows the error inline (DailyForm); the global toast comes from saveToDb
      console.error('Save failed:', err);
      setLocalItems(prev => prev.filter(i => i.id !== newItem.id));
      return false;
    } finally { 
      setIsSaving(false); 
    }
  };

  // Confirmation happens in the row's ConfirmDeleteButton
  const handleDelete = (id: string) => {
    if (editing?.tx.id === id) stopEditing(); // saving the edit would bring the deleted row back
    if (localItems.some(i => i.id === id)) return setLocalItems(prev => prev.filter(i => i.id !== id));
    return onDelete(id);
  };

  const tokens = {
    surface: 'bg-canvas',
    border: 'border-line',
    textPri: 'text-slate-100',
    textMuted: 'text-slate-400',
    closeBtn: `p-1.5 rounded-none transition-colors absolute top-3 right-3 z-10 hover:bg-surface-elevated text-slate-400`,
  };

  return (
    // No backdrop-blur: behind 75% black it barely shows, and it made every hover repaint in the modal re-blur the whole screen
    <div className="fixed inset-0 z-200 flex items-center justify-center p-3 sm:p-4 bg-black/75 animate-in fade-in duration-150">
      <div ref={trapRef} role="dialog" aria-modal="true" aria-label="รายละเอียดรายวัน" tabIndex={-1} 
        className={`${tokens.surface} shadow-[0_16px_48px_rgb(0_0_0/calc(0.6*var(--shadow-k)))] w-full max-w-[1220px] flex flex-col md:flex-row animate-in zoom-in-95 duration-200 border-x border-b border-line-strong overflow-hidden relative md:h-[780px] md:min-h-[650px] md:max-h-[calc(100vh-2rem)] h-[90vh]`}
        style={{ borderTop: `4px solid ${tc('accent')}`, borderRadius: 0 }}
      >

        <button type="button" onClick={requestClose} className={tokens.closeBtn} title="ปิด" aria-label="ปิด">
          <X className="w-4 h-4" />
        </button>

        {/* The day side keeps the ~700px its header row needs; every pixel past that goes to the suggestions */}
        <div className={`flex flex-col w-full md:w-[700px] md:max-w-[62%] md:shrink-0 border-b md:border-b-0 md:border-r ${tokens.border} h-[55vh] md:h-full min-h-0 bg-surface-hover`}>
          <div className={`px-5 py-3.5 border-b ${tokens.border} shrink-0 pr-12 md:pr-5`}>
            <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              {/* Header Date Navigation Bar */}
              <div className="flex items-center gap-1.5 flex-wrap">
                {/* Previous Day Button */}
                <button
                  type="button"
                  onClick={() => handleStepDay(-1)}
                  className="p-1 rounded-none border border-line-strong bg-surface hover:bg-surface-elevated hover:border-accent-ink text-slate-300 hover:text-white transition-all cursor-pointer"
                  title="วันก่อนหน้า (-1 วัน)"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {/* Thai Day Color Badge */}
                {thaiDay && (
                  <span 
                    className="w-6 h-6 flex items-center justify-center text-[11px] font-black rounded-none border shrink-0 select-none shadow-xs"
                    style={{ 
                      backgroundColor: thaiDay.bg, 
                      borderColor: thaiDay.border, 
                      color: readable(thaiDay.color) 
                    }}
                    title={thaiDay.fullName}
                  >
                    {thaiDay.label}
                  </span>
                )}

                {/* Interactive Date Picker Trigger */}
                <div className="relative inline-block">
                  <DatePicker
                    value={activeDateStr}
                    onChange={handleDateChange}
                    dayTypes={dayTypes}
                    dayTypeConfig={dayTypeConfig}
                    customTrigger={({ setOpen, open }) => (
                      <button
                        type="button"
                        onClick={() => setOpen(!open)}
                        className="group flex items-center gap-1.5 px-2 py-0.5 rounded-pill border border-transparent hover:border-line-strong hover:bg-surface transition-all cursor-pointer text-left"
                        title="คลิกเพื่อเลือกวัน/เดือน/ปี"
                      >
                        <h2 className={`text-base font-black tracking-tight ${tokens.textPri} group-hover:text-accent-ink transition-colors`}>
                          {displayDate}
                        </h2>
                        <Calendar className="w-3.5 h-3.5 text-slate-400 group-hover:text-accent-ink transition-colors" />
                        <span className={`text-xs font-bold ${tokens.textMuted}`}>
                          วัน{dayOfWeek}
                        </span>
                        <ChevronDown className="w-3 h-3 text-slate-500 group-hover:text-white transition-colors" />
                      </button>
                    )}
                  />
                </div>

                {/* Next Day Button */}
                <button
                  type="button"
                  onClick={() => handleStepDay(1)}
                  className="p-1 rounded-none border border-line-strong bg-surface hover:bg-surface-elevated hover:border-accent-ink text-slate-300 hover:text-white transition-all cursor-pointer"
                  title="วันถัดไป (+1 วัน)"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                {handleDayTypeChange ? (
                  <DayTypeSelect
                    value={dayTypeId}
                    onChange={(newVal) => handleDayTypeChange(activeDateStr, newVal)}
                    dayTypeConfig={dayTypeConfig}
                    dateStr={activeDateStr}
                    size="xs"
                    topOffset={44}
                  />
                ) : currentDayType && (
                  <span
                    className="px-2 py-0.5 text-[11px] font-black tracking-wider uppercase rounded-pill border shrink-0"
                    style={{
                      backgroundColor: `rgba(${hexToRgb(currentDayType.color || tc('ink-body'))}, 0.12)`,
                      borderColor: `rgba(${hexToRgb(currentDayType.color || tc('ink-body'))}, 0.35)`,
                      color: readable(currentDayType.color || tc('gray-300'))
                    }}
                  >
                    {currentDayType.label}
                  </span>
                )}
              </div>
            </div>

            {/* Sort Controls */}
            {dayTx.length > 0 && (
              <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                <div className="relative grid grid-cols-2 p-0.5 rounded-pill border border-line-strong bg-surface">
                  <span aria-hidden className="m-slide absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/2)] rounded-pill bg-accent/15"
                    style={{ translate: sortBy === 'amount' ? '100% 0' : '0 0' }} />
                  <button
                    type="button"
                    onClick={() => setSortBy('category')}
                    title="เรียงตามหมวดหมู่"
                    aria-label="เรียงตามหมวดหมู่"
                    aria-pressed={sortBy === 'category'}
                    className={`relative flex items-center justify-center gap-1 px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      sortBy === 'category' ? 'text-accent-ink' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Tag className="w-3 h-3 shrink-0" />
                    <span>หมวดหมู่</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSortBy('amount')}
                    title="เรียงตามจำนวนเงิน"
                    aria-label="เรียงตามจำนวนเงิน"
                    aria-pressed={sortBy === 'amount'}
                    className={`relative flex items-center justify-center gap-1 px-1.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                      sortBy === 'amount' ? 'text-accent-ink' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ArrowDownWideNarrow className="w-3 h-3 shrink-0" />
                    <span>จำนวนเงิน</span>
                  </button>
                </div>
              </div>
            )}
            </div>

            {/* Day Financial HUD Summary */}
            <div className="flex items-center gap-2 mt-2 flex-wrap tabular-nums tracking-tight">
              {isPlan && (
                <span title="วันที่ยังไม่ถึง ยอดของวันนี้ยังเป็นแผน" className={`${PILL} ${PLAN_TONE}`}>แผน</span>
              )}
              {totalInc > 0 && (
                <span className={`${PILL} ${isPlan ? PLAN_TONE : 'bg-emerald-950/40 text-emerald-400 border-emerald-800/40'}`}>
                  <span className="font-medium">รับ</span> +{formatBaht(totalInc)}
                </span>
              )}
              {totalExp > 0 && (
                <span className={`${PILL} ${isPlan ? PLAN_TONE : 'bg-expense/10 text-expense border-expense/40'}`}>
                  <span className="font-medium">จ่าย</span> −{formatBaht(totalExp)}
                </span>
              )}
              {netSavings !== 0 && (
                <span className={`${PILL} ${isPlan ? PLAN_TONE : 'bg-savings/10 text-savings border-savings/30'}`}>
                  <span className="font-medium">ลงทุน/ออม</span> {netSavings > 0 ? '' : '−'}{formatBaht(Math.abs(netSavings))}
                </span>
              )}
              {/* without both sides it would only repeat รับ or จ่าย */}
              {totalInc > 0 && totalExp > 0 && (
                <span className={`${PILL} ${isPlan ? PLAN_TONE : net >= 0 ? 'bg-income/10 text-income border-income/30' : 'bg-danger/10 text-danger border-danger/30'}`}>
                  <span className="font-medium">คงเหลือ</span>
                  {net >= 0 ? `+${formatBaht(net)}` : `−${formatBaht(Math.abs(net))}`}
                </span>
              )}
              <DayNoteField key={activeDateStr} dateStr={activeDateStr} note={dayNotes[activeDateStr] ?? NO_NOTE} onSave={handleDayNoteChange} />
            </div>
          </div>

          <TransactionList
            key={`list-${activeDateStr}`}
            dayTx={dayTx}
            catMap={catMap}
            handleDelete={handleDelete}
            sortBy={sortBy}
            onEdit={startEdit}
            editingId={editing?.tx.id}
          />

          {warnUnsaved && (
            <p role="alert" className="shrink-0 flex items-center gap-1.5 px-4 py-2 border-t border-line text-xs font-bold text-warn">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {editing ? 'ยังไม่ได้บันทึกที่แก้ ทำซ้ำอีกครั้งเพื่อทิ้ง' : 'มีรายการที่พิมพ์ค้างอยู่ กดปิดอีกครั้งเพื่อทิ้ง'}
            </p>
          )}

          {/* Not keyed by day: what is being typed follows along when stepping to another day */}
          <DailyForm
            key={editing?.tx.id ?? 'new'}
            initial={editing?.values ?? draft}
            isEditing={!!editing}
            onCancelEdit={stopEditing}
            onSubmitItem={handleSave}
            categories={categories}
            cashflowGroups={cashflowGroups}
            defaultType="expense"
            defaultCategoryId={defaultExpenseCatId}
            isProcessing={isSaving}
            externalFormSetter={(methods) => { formMethodsRef.current = methods; }}
            onTypeChange={setCurrentFormType}
          />
        </div>

        <QuickSuggest 
          transactions={transactions}
          categories={categories}
          catMap={catMap}
          cashflowGroups={cashflowGroups}
          formType={currentFormType}
          suggCatFilter={suggCatFilter}
          setSuggCatFilter={setSuggCatFilter}
          onApplySuggestion={applySuggestion}
          isProcessing={isSaving}
          frequentItems={frequentItems}
          compact
          recordedKeys={recordedKeys}
          headerSlot={<RecurringSection targetDate={activeDateStr} localRows={knownRows} catMap={catMap} onApply={applySuggestion} />}
        />

      </div>
    </div>
  );
}