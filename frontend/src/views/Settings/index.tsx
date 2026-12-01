import React, { useState, useMemo, useCallback, useRef, useEffect, memo } from 'react';
import { Settings2, Info, Coins, Wallet, PiggyBank, Feather, Hourglass } from 'lucide-react';
import { Category, CashflowGroup, DayType, TransactionDisplay } from '../../types';

import OrphanWarningBanner from './components/OrphanWarningBanner';
import FlipBox from './components/FlipBox';
import SectionCard from './components/SectionCard';
import CategoryRow from './components/CategoryRow';
import CashflowGroupsCard from './components/CashflowGroupsCard';
import BudgetsCard from './components/BudgetsCard';
import TabToggleRow from './components/TabToggleRow';
import DayTypesCard from './components/DayTypesCard';
import DangerZone from './components/DangerZone';
import CategoryShadeRow from './components/CategoryShadeRow';
import { DEFAULT_SHADE_STRENGTH } from '@/utils/categoryColors';
import { countTxByGroup } from './settingsHelpers';

const EXPENSE_ICON = <Wallet className="w-4 h-4" />;
const INCOME_ICON = <Coins className="w-4 h-4" />;
const SAVINGS_ICON = <PiggyBank className="w-4 h-4" />;

export interface SettingsViewProps {
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  setCashflowGroups: React.Dispatch<React.SetStateAction<CashflowGroup[]>>;
  handleAddCategory: (type?: string) => Promise<any> | void;
  handleCategoryChange: (catId: string, field: string, value: any) => void;
  handleDeleteCategory: (id: string) => void;
  handleMoveCategory: (id: string, direction: string) => void;
  handleAddCashflowGroup: () => void;
  handleUpdateCashflowGroup: (group: any, options?: { silent?: boolean }) => void | Promise<any>;
  handleDeleteCashflowGroup: (id: string) => void;
  handleMoveCashflowGroup: (id: string, direction: 'UP' | 'DOWN') => void;
  dayTypeConfig: DayType[];
  handleDayTypeConfigChange: (id: string, field: string, value: any) => void;
  handleAddDayType: () => void;
  handleDeleteDayType: (id: string) => void;
  handleMoveDayType: (id: string, direction: 'UP' | 'DOWN') => void;
  handleDeleteAllData: () => void;
  transactions: TransactionDisplay[];
  triggerToast?: (msg: string, type?: string) => void;
  portfolioEnabled?: boolean;
  onPortfolioEnabledChange?: (on: boolean) => void;
  countdownEnabled?: boolean;
  onCountdownEnabledChange?: (on: boolean) => void;
  /** หน้าภาพรวมแบบ Lite (Kakeibo เป็นหน้าแรก, ไม่มี Dashboard) */
  liteOverview?: boolean;
  onLiteOverviewChange?: (on: boolean) => void;
  /** 0–100 spread of category shades inside a group */
  shadeStrength?: number;
  onShadePreview?: (n: number) => void;
  onShadeSave?: (n: number) => unknown;
}

const SettingsView = memo(function SettingsView({
  categories = [], handleAddCategory, handleCategoryChange, handleDeleteCategory, handleMoveCategory,
  dayTypeConfig = [], handleDayTypeConfigChange, handleDeleteAllData,
  cashflowGroups = [], setCashflowGroups,
  handleAddCashflowGroup, handleUpdateCashflowGroup, handleDeleteCashflowGroup, handleMoveCashflowGroup,
  transactions = [],
  handleAddDayType, handleDeleteDayType, handleMoveDayType,
  triggerToast,
  portfolioEnabled = true, onPortfolioEnabledChange,
  countdownEnabled = true, onCountdownEnabledChange,
  liteOverview = false, onLiteOverviewChange,
  shadeStrength = DEFAULT_SHADE_STRENGTH, onShadePreview, onShadeSave,
}: SettingsViewProps) {
  const [newCatId, setNewCatId] = useState<string | null>(null);
  
  const onAddCategory = useCallback(async (type: string) => {
    try {
      const addedId = await handleAddCategory(type);
      if (addedId) {
        setNewCatId(addedId);
      }
    } catch (err) {
      console.error('Failed to add category:', err);
    }
  }, [handleAddCategory]);

  const addExpenseAction = useMemo(() => ({
    label: 'เพิ่มรายจ่าย', onClick: () => onAddCategory('expense')
  }), [onAddCategory]);

  const addIncomeAction = useMemo(() => ({
    label: 'เพิ่มรายรับ', onClick: () => onAddCategory('income')
  }), [onAddCategory]);

  const addSavingsAction = useMemo(() => ({
    label: 'เพิ่มหมวดหมู่', onClick: () => onAddCategory('savings')
  }), [onAddCategory]);

  const handleChangeCashflowGroup = useCallback(async (id: string, field: string, value: any) => {
    // 1. Optimistic Update
    setCashflowGroups(prev => prev.map(g => g.id === id ? { ...g, [field]: value } : g));

    // 2. Persistent Save (silent to prevent toast storms during debounced typing)
    const group = cashflowGroups.find(g => g.id === id);
    if (group) {
      try {
        await handleUpdateCashflowGroup({ ...group, [field]: value }, { silent: true });
      } catch {
        // Roll back only this field, and only while it still holds this edit — newer edits (any group, any field) stay
        setCashflowGroups(prev => prev.map(g =>
          g.id === id && (g as any)[field] === value ? { ...g, [field]: (group as any)[field] } : g));
        return false;
      }
    }
    return true;
  }, [cashflowGroups, setCashflowGroups, handleUpdateCashflowGroup]);

  const [cashflowDeleteError, setCashflowDeleteError] = useState<{ id: string; msg: string } | null>(null);
  const cashflowDeleteErrorTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (cashflowDeleteErrorTimer.current) clearTimeout(cashflowDeleteErrorTimer.current);
  }, []);

  const handleDeleteGroup = useCallback((id: string) => {
    if (categories.some(c => c.cashflowGroup === id)) {
      if (cashflowDeleteErrorTimer.current) clearTimeout(cashflowDeleteErrorTimer.current);
      setCashflowDeleteError({ id, msg: 'ไม่สามารถลบได้ มีหมวดหมู่กำลังใช้งานกลุ่มนี้อยู่' });
      cashflowDeleteErrorTimer.current = setTimeout(() => {
        setCashflowDeleteError(null);
        cashflowDeleteErrorTimer.current = null;
      }, 4000);
      return;
    }
    handleDeleteCashflowGroup(id);
  }, [categories, handleDeleteCashflowGroup]);


  const txCountByGroup = useMemo(() => countTxByGroup(categories, transactions), [transactions, categories]);

  const incomeCategories = useMemo(() => 
    [...categories].filter(c => c.type === 'income').sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)), 
  [categories]);

  const expenseCategories = useMemo(() => 
    [...categories].filter(c => c.type === 'expense').sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)), 
  [categories]);

  const savingsCategories = useMemo(() =>
    [...categories].filter(c => c.type === 'savings').sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0)),
  [categories]);

  const savingsGroups = useMemo(() =>
    cashflowGroups.filter(g => g.type === 'savings').sort((a, b) => a.order_index - b.order_index),
    [cashflowGroups]
  );

  const incomeGroups = useMemo(() =>
    cashflowGroups.filter(g => g.type === 'income').sort((a, b) => a.order_index - b.order_index),
    [cashflowGroups]
  );

  const expenseGroups = useMemo(() => 
    cashflowGroups.filter(g => g.type === 'expense').sort((a, b) => a.order_index - b.order_index),
    [cashflowGroups]
  );

  return (
    <div className="w-full px-1 pt-1 pb-10">

      <div className="flex items-center justify-between mb-4 gap-4">
        <h1 className="text-lg font-black tracking-wide flex items-center gap-2.5 text-ink-display">
          <Settings2 className="w-5 h-5 text-accent-ink" /> 
          <span>การตั้งค่าระบบ</span>
        </h1>
        <div className="flex items-center gap-2 px-3 py-1.5 border text-[11px] font-semibold rounded-pill bg-surface border-line text-ink-soft">
          <Info className="w-4 h-4 shrink-0 text-accent-ink" />
          <span><b>NEED/WANT/SAVE</b> = รูปแบบการจัดสรรเงิน · สีหมวดหมู่ไล่เฉดจากสีกลุ่ม</span>
        </div>
      </div>

      <OrphanWarningBanner categories={categories} cashflowGroups={cashflowGroups} />

      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[1.2fr_1fr] gap-4 items-start mb-4">

        {/* ── LEFT COLUMN: Categories ── */}
        <div className="flex flex-col gap-4">
          <SectionCard
            accentColor="brand"
            icon={EXPENSE_ICON}
            title="หมวดหมู่รายจ่าย"
            badge={expenseCategories.length}
            action={addExpenseAction}
          >
            <FlipBox>
              {expenseCategories.map((cat, idx) => (
                <CategoryRow key={cat.id} cat={cat} isNew={cat.id === newCatId} isIncome={false}
                  onMove={handleMoveCategory} onChange={handleCategoryChange}
                  onDelete={handleDeleteCategory} cashflowGroups={cashflowGroups}
                  filteredGroups={expenseGroups}
                  isFirst={idx === 0} isLast={idx === expenseCategories.length - 1} />
              ))}
              {expenseCategories.length === 0 && (
                <p className="text-center py-6 text-xs text-ink-muted">ยังไม่มีหมวดหมู่รายจ่าย</p>
              )}
            </FlipBox>
          </SectionCard>

          <SectionCard
            accentColor="purple"
            icon={SAVINGS_ICON}
            title="หมวดหมู่การลงทุนและการออมเงิน"
            badge={savingsCategories.length}
            action={addSavingsAction}
          >
            <FlipBox>
              {savingsCategories.map((cat, idx) => (
                <CategoryRow key={cat.id} cat={cat} isNew={cat.id === newCatId}
                  placeholder="ชื่อสินทรัพย์/บัญชีออม"
                  onMove={handleMoveCategory} onChange={handleCategoryChange}
                  onDelete={handleDeleteCategory} cashflowGroups={cashflowGroups}
                  filteredGroups={savingsGroups}
                  isFirst={idx === 0} isLast={idx === savingsCategories.length - 1} />
              ))}
              {savingsCategories.length === 0 && (
                <p className="text-center py-6 text-xs text-ink-muted">
                  {savingsGroups.length === 0
                    ? 'ยังไม่มีกลุ่มชนิด "ลงทุน/ออม" — เพิ่มกลุ่มแล้วเปลี่ยนประเภทเป็น ลงทุน/ออม ที่การ์ดกลุ่ม'
                    : 'ยังไม่มีหมวดหมู่การลงทุนและการออมเงิน'}
                </p>
              )}
            </FlipBox>
          </SectionCard>

          <SectionCard
            accentColor="emerald"
            icon={INCOME_ICON}
            title="หมวดหมู่รายรับ"
            badge={incomeCategories.length}
            action={addIncomeAction}
          >
            <FlipBox>
              {incomeCategories.map((cat, idx) => (
                <CategoryRow key={cat.id} cat={cat} isNew={cat.id === newCatId} isIncome={true}
                  onMove={handleMoveCategory} onChange={handleCategoryChange}
                  onDelete={handleDeleteCategory} cashflowGroups={cashflowGroups}
                  filteredGroups={incomeGroups}
                  isFirst={idx === 0} isLast={idx === incomeCategories.length - 1} />
              ))}
              {incomeCategories.length === 0 && (
                <p className="text-center py-6 text-xs text-ink-muted">ยังไม่มีหมวดหมู่รายรับ</p>
              )}
            </FlipBox>
          </SectionCard>
        </div>

        {/* ── RIGHT COLUMN: Structure, Settings & Danger Zone ── */}
        <div className="flex flex-col gap-4">


          <CashflowGroupsCard 
            cashflowGroups={cashflowGroups}
            handleAddCashflowGroup={handleAddCashflowGroup}
            handleMoveCashflowGroup={handleMoveCashflowGroup}
            handleChangeCashflowGroup={handleChangeCashflowGroup}
            handleDeleteGroup={handleDeleteGroup}
            cashflowDeleteError={cashflowDeleteError}
            txCountByGroup={txCountByGroup}
            categories={categories}
          />

          {onShadePreview && onShadeSave && (
            <CategoryShadeRow value={shadeStrength} onPreview={onShadePreview} onSave={onShadeSave}
              categories={categories} cashflowGroups={cashflowGroups} />
          )}

          <BudgetsCard cashflowGroups={cashflowGroups} />

          {onPortfolioEnabledChange && (
            <TabToggleRow icon={SAVINGS_ICON} title="พอร์ตลงทุน" enabled={portfolioEnabled} onChange={onPortfolioEnabledChange}
              onText='แสดงแท็บ "พอร์ตลงทุน" และสรุปพอร์ตในหน้าภาพรวม' offText="ซ่อนไว้ ข้อมูลสินทรัพย์และรายการซื้อขายยังอยู่ครบ" />
          )}

          {onCountdownEnabledChange && (
            <TabToggleRow icon={<Hourglass className="w-4 h-4" />} title="นับวัน" enabled={countdownEnabled} onChange={onCountdownEnabledChange}
              onText='แสดงแท็บ "นับวัน" (วันหมดอายุ วันต่ออายุ วันสำคัญ)' offText="ซ่อนไว้ รายการที่นับไว้ยังอยู่ครบ" />
          )}

          {onLiteOverviewChange && (
            <TabToggleRow icon={<Feather className="w-4 h-4" />} title="หน้าภาพรวมแบบ Lite" enabled={liteOverview} onChange={onLiteOverviewChange}
              onText="หน้าภาพรวมเป็น Kakeibo (โหลดเบา)" offText="ภาพรวมแบบเต็ม: Dashboard กราฟครบ (ไม่มี Kakeibo)" />
          )}

          <DayTypesCard
            dayTypeConfig={dayTypeConfig}
            handleAddDayType={handleAddDayType}
            handleMoveDayType={handleMoveDayType}
            handleDayTypeConfigChange={handleDayTypeConfigChange}
            handleDeleteDayType={handleDeleteDayType}
          />
        </div>
      </div>

      <DangerZone handleDeleteAllData={handleDeleteAllData} />
    </div>
  );
});

export default SettingsView;
