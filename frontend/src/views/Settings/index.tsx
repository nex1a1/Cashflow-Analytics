import React, { useState, useCallback, memo } from 'react';
import { Coins, Wallet, PiggyBank, Feather, Hourglass } from 'lucide-react';
import type { Category, CashflowGroup, DayType, TransactionDisplay } from '../../types';

import TypeSection from './components/TypeSection';
import BudgetsCard from './components/BudgetsCard';
import TabToggleRow from './components/TabToggleRow';
import DayTypesCard from './components/DayTypesCard';
import BackupCard from './components/BackupCard';
import DangerZone from './components/DangerZone';
import CategoryShadeRow from './components/CategoryShadeRow';
import { useUsageCounts } from './useUsageCounts';
import { DEFAULT_SHADE_STRENGTH } from '@/utils/categoryColors';

const EXPENSE_ICON = <Wallet className="w-4 h-4" />;
const INCOME_ICON = <Coins className="w-4 h-4" />;
const SAVINGS_ICON = <PiggyBank className="w-4 h-4" />;

export interface SettingsViewProps {
  categories: Category[];
  cashflowGroups: CashflowGroup[];
  setCashflowGroups: React.Dispatch<React.SetStateAction<CashflowGroup[]>>;
  handleAddCategory: (type?: string, groupId?: string) => Promise<string | undefined> | void;
  handleCategoryChange: (catId: string, field: string, value: unknown) => void;
  handleDeleteCategory: (id: string) => void;
  handleReorderCategories: (ids: string[]) => void;
  handleAddCashflowGroup: (type?: CashflowGroup['type']) => Promise<string | undefined> | void;
  handleUpdateCashflowGroup: (group: CashflowGroup, options?: { silent?: boolean }) => void | Promise<void>;
  handleDeleteCashflowGroup: (id: string) => void;
  handleReorderCashflowGroups: (ids: string[]) => void;
  dayTypeConfig: DayType[];
  handleDayTypeConfigChange: (id: string, field: string, value: unknown) => void;
  handleAddDayType: () => void;
  handleDeleteDayType: (id: string) => void;
  handleReorderDayTypes: (ids: string[]) => void;
  handleDeleteAllData: () => void;
  transactions: TransactionDisplay[];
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
  categories = [], handleAddCategory, handleCategoryChange, handleDeleteCategory, handleReorderCategories,
  dayTypeConfig = [], handleDayTypeConfigChange, handleDeleteAllData,
  cashflowGroups = [], setCashflowGroups,
  handleAddCashflowGroup, handleUpdateCashflowGroup, handleDeleteCashflowGroup, handleReorderCashflowGroups,
  transactions = [],
  handleAddDayType, handleDeleteDayType, handleReorderDayTypes,
  portfolioEnabled = true, onPortfolioEnabledChange,
  countdownEnabled = true, onCountdownEnabledChange,
  liteOverview = false, onLiteOverviewChange,
  shadeStrength = DEFAULT_SHADE_STRENGTH, onShadePreview, onShadeSave,
}: SettingsViewProps) {
  const [newCatId, setNewCatId] = useState<string | null>(null);
  const [newGroupId, setNewGroupId] = useState<string | null>(null);
  const usage = useUsageCounts(transactions);

  const onAddCategory = useCallback(async (type: string, groupId: string) => {
    const id = await handleAddCategory(type, groupId);
    if (id) setNewCatId(id);
  }, [handleAddCategory]);

  const onAddGroup = useCallback(async (type: CashflowGroup['type']) => {
    const id = await handleAddCashflowGroup(type);
    if (id) setNewGroupId(id);
  }, [handleAddCashflowGroup]);

  const handleChangeCashflowGroup = useCallback(async (id: string, field: string, value: unknown) => {
    // 1. Optimistic Update
    setCashflowGroups(prev => prev.map(g => g.id === id ? { ...g, [field]: value } : g));

    // 2. Persistent save (silent: a toast for every small edit is noise)
    const group = cashflowGroups.find(g => g.id === id);
    if (group) {
      try {
        await handleUpdateCashflowGroup({ ...group, [field]: value }, { silent: true });
      } catch {
        // Roll back only this field, and only while it still holds this edit — newer edits (any group, any field) stay
        setCashflowGroups(prev => prev.map(g =>
          g.id === id && g[field as keyof typeof g] === value ? { ...g, [field]: group[field as keyof typeof group] } : g));
        return false;
      }
    }
    return true;
  }, [cashflowGroups, setCashflowGroups, handleUpdateCashflowGroup]);

  const tree = {
    categories, cashflowGroups, counts: usage?.categories ?? null, newCatId, newGroupId,
    onAddGroup, onReorderGroups: handleReorderCashflowGroups,
    onChangeGroup: handleChangeCashflowGroup, onDeleteGroup: handleDeleteCashflowGroup,
    onAddCategory, onChangeCategory: handleCategoryChange, onDeleteCategory: handleDeleteCategory,
    onReorderCategories: handleReorderCategories,
  };

  return (
    <div className="w-full px-1 pt-1 pb-10">
      <h1 className="sr-only">การตั้งค่าระบบ</h1>
      {/* below 2xl the category rows need the full width, so the other cards go under them */}
      <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_440px] gap-4 items-start">
        <div className="min-w-0 flex flex-col gap-4">
          <TypeSection {...tree} type="expense" title="รายจ่าย" icon={EXPENSE_ICON} accentColor="orange" wide
            hint="NEED = จำเป็น · WANT = ตามใจ เป็นค่าเริ่มต้นของรายการใหม่ในกลุ่ม · สีของหมวดไล่เฉดจากสีกลุ่ม · ตัวเลขท้ายแถวคือจำนวนรายการที่ใช้อยู่ นับทุกเดือน" />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <TypeSection {...tree} type="income" title="รายรับ" icon={INCOME_ICON} accentColor="emerald" />
            <TypeSection {...tree} type="savings" title="ลงทุน/ออม" icon={SAVINGS_ICON} accentColor="purple" />
          </div>
        </div>
        <div className="min-w-0 flex flex-col gap-4">
          <BudgetsCard cashflowGroups={cashflowGroups} />
          <div className="flex flex-col gap-px">
            {onLiteOverviewChange && (
              <TabToggleRow icon={<Feather className="w-4 h-4" />} title="หน้าภาพรวมแบบย่อ (Lite)" enabled={liteOverview} onChange={onLiteOverviewChange}
                onText="ใช้หน้า Kakeibo เป็นภาพรวม เปิดเร็วกว่า ไม่มีกราฟ" offText="ใช้หน้าภาพรวมแบบเต็ม มีกราฟครบ" />
            )}
            {onPortfolioEnabledChange && (
              <TabToggleRow icon={SAVINGS_ICON} title="แท็บพอร์ตลงทุน" enabled={portfolioEnabled} onChange={onPortfolioEnabledChange}
                onText="แสดงแท็บ และสรุปพอร์ตในหน้าภาพรวม" offText="ซ่อนไว้ ข้อมูลสินทรัพย์และรายการซื้อขายยังอยู่ครบ" />
            )}
            {onCountdownEnabledChange && (
              <TabToggleRow icon={<Hourglass className="w-4 h-4" />} title="แท็บนับวัน" enabled={countdownEnabled} onChange={onCountdownEnabledChange}
                onText="แสดงแท็บ (วันหมดอายุ วันต่ออายุ วันสำคัญ)" offText="ซ่อนไว้ รายการที่นับไว้ยังอยู่ครบ" />
            )}
          </div>
          {onShadePreview && onShadeSave && (
            <CategoryShadeRow value={shadeStrength} onPreview={onShadePreview} onSave={onShadeSave}
              categories={categories} cashflowGroups={cashflowGroups} />
          )}
          <DayTypesCard dayTypeConfig={dayTypeConfig} counts={usage?.dayTypes ?? null}
            handleAddDayType={handleAddDayType} handleReorderDayTypes={handleReorderDayTypes}
            handleDayTypeConfigChange={handleDayTypeConfigChange} handleDeleteDayType={handleDeleteDayType} />
          <BackupCard />
          <DangerZone handleDeleteAllData={handleDeleteAllData} />
        </div>
      </div>
    </div>
  );
});

export default SettingsView;
