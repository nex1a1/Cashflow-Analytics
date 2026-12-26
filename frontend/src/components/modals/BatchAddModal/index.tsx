import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { CalendarPlus, X, Zap, CheckCircle, AlertTriangle } from 'lucide-react';
import { useConfirmTimeout } from '@/hooks/useConfirmTimeout';
import FieldError from '../../shared/FieldError';
import BatchForm, { BatchFormValues, ExternalFormControls } from './BatchForm';
import QuickSuggest from './QuickSuggest';
import CartList from './CartList';
import RecurringSection from '../../shared/RecurringSection';
import { RecurringItem, RecurringRow } from '@/utils/recurring';
import { Category, CashflowGroup, DayType, FrequentItem, AllocationType, TransactionPayload } from '../../../types';
import { tc } from '@/constants/theme';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { usePortfolio } from '@/context/PortfolioContext';
import { signedTradeAmount, tradeSuggestions } from '@/views/Portfolio/portfolioHelpers';
import { bahtToSatang, satangToBaht, formatMoney } from '@/utils/formatters';

export interface PendingBatchItem {
  id: string;
  date: string;
  category: string;
  category_id?: string;
  description: string;
  amount: number;
  allocation_type?: AllocationType | null;
  dayNote?: string;
  _catObj?: Category & { _group?: CashflowGroup };
  _isInc?: boolean;
  /** หมวดลงทุน/ออม — amount เก็บเป็นค่าบวกในตะกร้า ติดลบตอนบันทึกถ้า side = 'sell' */
  _isSavings?: boolean;
  side?: 'buy' | 'sell';
  asset_id?: string | null;
  units?: number | null;
}

export interface BatchAddModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveBatch: (items: TransactionPayload[]) => Promise<any> | void;
  categories: Category[];
  defaultDate?: string;
  defaultType?: string;
  defaultCategory?: string;
  /** หมวดลงทุน/ออม: เลือกสินทรัพย์และซื้อ/ขายไว้ให้ตอนเปิด (มาจากปุ่มซื้อ/ขายในหน้าพอร์ต) */
  defaultAssetId?: string;
  defaultSide?: 'buy' | 'sell';
  frequentItems?: FrequentItem[];
  dayTypes?: Record<string, string>;
  dayTypeConfig?: DayType[];
  cashflowGroups?: CashflowGroup[];
}

export default function BatchAddModal({
  isOpen, onClose, onSaveBatch,
  categories = [],
  defaultDate, defaultType, defaultCategory, defaultAssetId, defaultSide,
  frequentItems = [],
  dayTypes = {},
  dayTypeConfig = [],
  cashflowGroups = []
}: BatchAddModalProps) {
  const trapRef = useFocusTrap<HTMLDivElement>();
  const [pendingItems, setPendingItems] = useState<PendingBatchItem[]>([]);
  const [editingItem, setEditingItem] = useState<PendingBatchItem | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [suggCatFilter, setSuggCatFilter] = useState('ALL');
  const [currentFormType, setCurrentFormType] = useState(defaultType || 'expense');
  const [formDate, setFormDate] = useState(defaultDate || '');
  const [trade, setTrade] = useState<{ assetId: string; side: 'buy' | 'sell' }>({ assetId: '', side: 'buy' });
  const handleTradeChange = useCallback((assetId: string, side: 'buy' | 'sell') => setTrade({ assetId, side }), []);
  const { portfolio } = usePortfolio();

  const formMethodsRef = useRef<ExternalFormControls | null>(null);
  const prevIsOpen = useRef(false);

  useEffect(() => {
    if (isOpen && !prevIsOpen.current) {
      setPendingItems([]);
      setEditingItem(null);
      setSuggCatFilter('ALL');
      setCurrentFormType(defaultType || 'expense');
      
      if (formMethodsRef.current) {
        const { setValue, setFocus } = formMethodsRef.current;
        setValue('type', (defaultType as 'income' | 'expense' | 'savings') || 'expense');
        
        let catId = defaultCategory || '';
        if (defaultCategory && !categories.some(c => c.id === defaultCategory)) {
          catId = categories.find(c => c.name === defaultCategory)?.id || '';
        }
        if (!catId) catId = categories.find(c => c.type === (defaultType || 'expense'))?.id || '';
        
        setValue('categoryId', catId);
        setValue('assetId', defaultAssetId || '');
        setValue('side', defaultSide || 'buy');
        setTimeout(() => setFocus('amount'), 100);
      }
    }
    prevIsOpen.current = isOpen;
  }, [isOpen, defaultType, defaultCategory, defaultAssetId, defaultSide, categories]);

  // Safe Close Guard: with items in the cart, the first close (X / Esc) arms an inline warning;
  // closing again within 6s discards. Same two-step pattern as every delete in the app.
  const discardGuard = useConfirmTimeout(6000, { escCancels: false });
  const handleSafeClose = useCallback(() => {
    const close = () => {
      setPendingItems([]);
      setEditingItem(null);
      onClose();
    };
    if (pendingItems.length > 0) discardGuard.trigger(close);
    else close();
  }, [pendingItems.length, onClose, discardGuard]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        handleSafeClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleSafeClose]);

  const defaultExpenseCatId = categories.find(c => c.type === (defaultType || 'expense'))?.id || '';
  const resolvedDefaultCatId = defaultCategory
    ? (categories.find(c => c.id === defaultCategory || c.name === defaultCategory)?.id || defaultExpenseCatId)
    : defaultExpenseCatId;

  // เปิดจากปุ่มซื้อ/ขายในหน้าพอร์ต: หัวข้อและรายการแนะนำตามสินทรัพย์ที่เลือกอยู่ในฟอร์ม (เปลี่ยนตัวหรือฝั่งแล้วเปลี่ยนตาม)
  const tradeAsset = defaultAssetId && currentFormType === 'savings' ? portfolio?.assets.find(a => a.id === trade.assetId) : undefined;
  const tradeLabel = tradeAsset && `${trade.side === 'sell' ? 'ขาย' : 'ซื้อ'} ${tradeAsset.name}`;
  const title = tradeLabel ? `บันทึก${tradeLabel}` : 'สรุปค่าใช้จ่ายประจำวัน';
  const suggestions = useMemo(
    () => (tradeAsset ? tradeSuggestions(tradeAsset, trade.side, frequentItems, resolvedDefaultCatId) : frequentItems),
    [tradeAsset, trade.side, frequentItems, resolvedDefaultCatId],
  );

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

  const savingsFields = (data: BatchFormValues): Partial<PendingBatchItem> => {
    if (data.type !== 'savings') return { _isSavings: false, side: undefined, asset_id: null, units: null };
    return {
      _isSavings: true,
      side: data.side ?? 'buy',
      asset_id: data.assetId || null,
      units: data.assetId ? Number(data.units) : null,
    };
  };

  const handleAddSubmit = useCallback((data: BatchFormValues) => {
    const catObj = catMap[data.categoryId];
    const targetCatName = catObj?.name || 'อื่นๆ';
    
    if (editingItem) {
      // Update existing item in place
      setPendingItems(prev => prev.map(item => {
        if (item.id === editingItem.id) {
          return {
            ...item,
            date: data.date,
            category: targetCatName,
            category_id: data.categoryId,
            description: data.description || targetCatName,
            amount: Number(data.amount),
            allocation_type: data.allocation_type,
            _catObj: catObj,
            _isInc: data.type === 'income',
            ...savingsFields(data)
          };
        }
        return item;
      }));
      setEditingItem(null);
    } else {
      // Add new item to cart
      const newItem: PendingBatchItem = {
        id: `temp_${crypto.randomUUID()}`,
        date: data.date, 
        category: targetCatName,
        category_id: data.categoryId,
        description: data.description || targetCatName,
        amount: Number(data.amount), 
        allocation_type: data.allocation_type,
        dayNote: '',
        _catObj: catObj,
        _isInc: data.type === 'income',
        ...savingsFields(data)
      };
      setPendingItems(prev => [...prev, newItem]);
    }
  }, [catMap, editingItem]);

  const handleRemovePending = useCallback((id: string) => {
    setPendingItems(prev => prev.filter(i => i.id !== id));
    setEditingItem(prev => (prev?.id === id ? null : prev));
  }, []);

  const handleEditPending = useCallback((item: PendingBatchItem) => {
    setEditingItem(item);
  }, []);

  const handleCancelEdit = useCallback(() => {
    setEditingItem(null);
  }, []);
  
  const applyAddFormSuggestion = useCallback((s: any) => {
    if (formMethodsRef.current) {
      const { setValue, setFocus } = formMethodsRef.current;
      setValue('categoryId', s.categoryId, { skipAllocationDefault: !!s.allocation_type } as any);
      setValue('description', s.description || '');
      setValue('amount', Number(s.amount), { shouldValidate: true });
      if (s.allocation_type) {
        setValue('allocation_type', s.allocation_type);
      }
      setTimeout(() => setFocus('amount'), 10);
    }
  }, []);

  // รายการประจำ: ของในตะกร้านับว่า "ลงแล้ว" ด้วย — เปลี่ยนเดือนแล้วกดเติมต่อได้ทั้งปีในรอบเดียว
  const cartRows = useMemo<RecurringRow[]>(() => pendingItems.map(i => ({
    id: i.id, date: i.date, category_id: i._catObj?.id || i.category_id, description: i.description,
    amount: i.side === 'sell' ? -i.amount : i.amount, allocation_type: i.allocation_type, asset_id: i.asset_id,
  })), [pendingItems]);

  const applyRecurring = useCallback((item: RecurringItem) => {
    applyAddFormSuggestion(item);
    formMethodsRef.current?.setValue('date', item.suggestedDate, { shouldValidate: true });
  }, [applyAddFormSuggestion]);

  const fillMissingRecurring = useCallback((items: RecurringItem[]) => {
    setPendingItems(prev => [...prev, ...items.map((item): PendingBatchItem => {
      const catObj = catMap[item.categoryId];
      const isSavings = catObj?.type === 'savings';
      return {
        id: `temp_${crypto.randomUUID()}`,
        date: item.suggestedDate,
        category: catObj?.name || 'อื่นๆ',
        category_id: item.categoryId,
        description: item.description || catObj?.name || 'อื่นๆ',
        amount: item.amount,
        allocation_type: (item.allocation_type as AllocationType | null) ?? undefined,
        dayNote: '',
        _catObj: catObj,
        _isInc: catObj?.type === 'income',
        _isSavings: isSavings,
        side: isSavings ? 'buy' : undefined,
        asset_id: null,
        units: null,
      };
    })]);
  }, [catMap]);

  // element memoized so the memoized QuickSuggest panel does not re-render on every keystroke
  const recurringSlot = useMemo(() => (
    <RecurringSection
      targetDate={formDate}
      localRows={cartRows}
      catMap={catMap}
      onApply={applyRecurring}
      onFillMissing={fillMissingRecurring}
    />
  ), [formDate, cartRows, catMap, applyRecurring, fillMissingRecurring]);

  const [saveError, setSaveError] = useState<string | null>(null);
  const submitBatch = async () => {
    if (pendingItems.length === 0) return;
    setSaveError(null);
    setIsProcessing(true);
    try {
      const finalItems: TransactionPayload[] = pendingItems.map((item) => ({
        id: crypto.randomUUID(),
        date: item.date, 
        category: item.category,
        category_id: item._catObj?.id || item.category_id, 
        description: item.description, 
        amount: item._isSavings ? signedTradeAmount(item.side ?? 'buy', item.amount) : item.amount,
        asset_id: item._isSavings ? item.asset_id : null,
        units: item._isSavings ? item.units : null,
        allocation_type: item.allocation_type || 'want',
        dayNote: item.dayNote || ''
      }));
      await onSaveBatch(finalItems);
      setPendingItems([]);
      setEditingItem(null);
      onClose();
    } catch (err: any) {
      console.error('Batch save error:', err);
      setSaveError(`บันทึกไม่สำเร็จ${err?.message ? ` (${err.message})` : ''} รายการยังอยู่ในตะกร้า กดบันทึกอีกครั้งได้`);
    } finally {
      setIsProcessing(false);
    }
  };

  // Cart financial summary breakdowns — added up in satang so 0.10 + 0.20 against 0.30 nets to 0, not -0.00
  const totalExpense = useMemo(() =>
    satangToBaht(pendingItems.filter(i => !i._isInc && !i._isSavings).reduce((sum, i) => sum + bahtToSatang(i.amount), 0)),
    [pendingItems]
  );
  const netSavings = useMemo(() =>
    satangToBaht(pendingItems.filter(i => i._isSavings).reduce((sum, i) => sum + (i.side === 'sell' ? -1 : 1) * bahtToSatang(i.amount), 0)),
    [pendingItems]
  );
  const totalIncome = useMemo(() =>
    satangToBaht(pendingItems.filter(i => i._isInc).reduce((sum, i) => sum + bahtToSatang(i.amount), 0)),
    [pendingItems]
  );
  const netAmount = satangToBaht(bahtToSatang(totalIncome) - bahtToSatang(totalExpense) - bahtToSatang(netSavings));

  if (!isOpen) return null;

  const tokens = {
    surface: 'bg-canvas border-line-strong',
    headerFooter: 'bg-surface-hover border-line',
  };

  return (
    <div className="fixed inset-0 bg-black/80 z-100 flex items-center justify-center p-3 sm:p-6">
      <div ref={trapRef} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} 
        className={`rounded-none shadow-2xl shadow-black/80 flex flex-col w-full max-w-[1460px] h-[82vh] min-h-[540px] max-h-[820px] overflow-hidden border ${tokens.surface}`}
        style={{ borderTop: `4px solid ${tc('accent')}`, borderRadius: 0 }}
      >

        {/* Modal Header */}
        <div className={`px-5 py-4 border-b flex justify-between items-center shrink-0 ${tokens.headerFooter}`}>
          <h3 className="text-base font-bold flex items-center gap-2 text-slate-100">
            <CalendarPlus className="w-5 h-5 text-accent-ink" /> {title}
          </h3>
          <button 
            type="button" 
            onClick={handleSafeClose} 
            className="p-1.5 rounded-none transition-colors text-slate-400 hover:bg-surface-elevated hover:text-slate-200"
            title="ปิดหน้าต่าง"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {discardGuard.confirming && (
          <div role="alert" className="px-5 py-2.5 border-b tint-danger bg-danger/10 flex items-center gap-3 shrink-0">
            <AlertTriangle className="w-4 h-4 text-danger shrink-0" />
            <span className="text-sm text-ink-display">
              ยังมี <strong className="tabular-nums">{pendingItems.length}</strong> รายการในตะกร้าที่ยังไม่บันทึก
            </span>
            <span className="text-xs text-ink-muted">กดปิดหรือ Esc อีกครั้งเพื่อทิ้ง</span>
            <button type="button" onClick={discardGuard.cancel} className="ml-auto px-3 py-1.5 text-xs font-bold border border-line text-ink-soft hover:text-ink-display hover:border-line-strong">
              กลับไปแก้ต่อ
            </button>
            <button type="button" onClick={handleSafeClose} className="px-3 py-1.5 text-xs font-bold bg-danger-active text-on-accent">
              ทิ้งและปิด
            </button>
          </div>
        )}

        {/* 3-Column Content Area */}
        <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden bg-canvas">

          <BatchForm
            onSubmitItem={handleAddSubmit}
            categories={categories}
            cashflowGroups={cashflowGroups}
            defaultType={defaultType}
            defaultDate={defaultDate}
            defaultCategoryId={resolvedDefaultCatId}
            isProcessing={isProcessing}
            externalFormSetter={(methods) => { formMethodsRef.current = methods; }}
            onTypeChange={setCurrentFormType}
            onDateChange={setFormDate}
            onTradeChange={handleTradeChange}
            dayTypes={dayTypes}
            dayTypeConfig={dayTypeConfig}
            editingItem={editingItem}
            cart={pendingItems}
            onCancelEdit={handleCancelEdit}
          />

          <QuickSuggest
            categories={categories}
            catMap={catMap}
            cashflowGroups={cashflowGroups}
            formType={currentFormType}
            suggCatFilter={suggCatFilter}
            setSuggCatFilter={setSuggCatFilter}
            onApplySuggestion={applyAddFormSuggestion}
            isProcessing={isProcessing}
            frequentItems={suggestions}
            emptyText={tradeLabel && `ยังไม่เคยบันทึก${tradeLabel}`}
            headerSlot={tradeAsset ? undefined : recurringSlot}
          />

          <CartList
            pendingItems={pendingItems}
            onRemoveItem={handleRemovePending}
            onEditItem={handleEditPending}
            editingItemId={editingItem?.id}
            isProcessing={isProcessing}
          />

        </div>

        {/* Modal Footer with Accurate Total Breakdown */}
        <div className={`px-5 py-4 border-t flex flex-col sm:flex-row justify-between items-center shrink-0 gap-3 ${tokens.headerFooter}`}>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="font-bold text-xs text-slate-400">ยอดรวมในตะกร้า:</span>
            {pendingItems.length === 0 ? (
              <span className="text-sm font-bold text-slate-500">0.00 ฿</span>
            ) : (
              <div className="flex items-center gap-3 flex-wrap">
                {totalExpense > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium text-slate-400">รายจ่าย:</span>
                    <span className="text-base font-black text-expense tabular-nums">
                      {formatMoney(totalExpense)} ฿
                    </span>
                  </div>
                )}
                {netSavings !== 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium text-slate-400">ลงทุน/ออม:</span>
                    <span className="text-base font-black text-savings tabular-nums">
                      {netSavings < 0 ? '−' : ''}{formatMoney(Math.abs(netSavings))} ฿
                    </span>
                  </div>
                )}
                {totalIncome > 0 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] font-medium text-slate-400">รายรับ:</span>
                    <span className="text-base font-black text-emerald-400 tabular-nums">
                      +{formatMoney(totalIncome)} ฿
                    </span>
                  </div>
                )}
                {(totalExpense > 0 || netSavings !== 0) && totalIncome > 0 && (
                  <div className="flex items-center gap-1 pl-2 border-l border-line-strong">
                    <span className="text-[11px] font-medium text-slate-400">สุทธิ:</span>
                    <span className={`text-base font-black tabular-nums ${netAmount >= 0 ? 'text-emerald-400' : 'text-danger'}`}>
                      {netAmount >= 0 ? '+' : ''}{formatMoney(netAmount)} ฿
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="flex flex-col items-end gap-1 w-full sm:w-auto">
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              type="button" 
              onClick={handleSafeClose} 
              disabled={isProcessing}
              className="flex-1 sm:flex-none px-4 py-2 border rounded-none font-bold text-xs transition-all active:scale-95 disabled:opacity-50 text-slate-300 bg-surface-elevated/60 border-line hover:bg-surface-elevated"
            >
              ทิ้งข้อมูล
            </button>
            <button 
              type="button" 
              onClick={submitBatch} 
              disabled={pendingItems.length === 0 || isProcessing}
              className="flex-1 sm:flex-none px-5 py-2 disabled:opacity-50 text-canvas rounded-none font-bold text-xs flex justify-center items-center gap-2 shadow-xs transition-all active:scale-95 bg-income hover:bg-income/90 border border-income"
            >
              {isProcessing ? <Zap className="w-4 h-4 animate-pulse" /> : <CheckCircle className="w-4 h-4" />}
              {isProcessing ? 'กำลังบันทึก...' : 'บันทึกทั้งหมด'}
            </button>
          </div>
          <FieldError id="batch-submit-err" message={saveError} />
          </div>
        </div>

      </div>
    </div>
  );
}