import React, { createContext, use, useState, useEffect, useCallback, useMemo, useRef, ReactNode } from 'react';
import { AppDataContextValue, CashflowGroup, TransactionPayload } from '../types';
import { DEFAULT_CATEGORIES } from '../constants';
import { getPeriodDateRange, rowsFetchEnd } from '../utils/dateHelpers';
import { latestOnly } from '../utils/latestOnly';
import { parseShadeStrength, withGroupColors } from '../utils/categoryColors';
import useJsonSetting from '../hooks/useJsonSetting';
import { CYCLE_PREFIX, isCyclePeriod, isSingleUnitPeriod, shiftMonth, stripCycle } from '../utils/payCycle';
import useCashflowGroups from '../hooks/useCashflowGroups';
import useCategories from '../hooks/useCategories';
import useDayTypes from '../hooks/useDayTypes';
import useTransactionData from '../hooks/useTransactionData';
import useImportCSV from '../hooks/useImportCSV';
import { useToast } from './ToastContext';

const AppDataContext = createContext<AppDataContextValue | undefined>(undefined);

export interface AppDataProviderProps {
  children: ReactNode;
}

export const AppDataProvider: React.FC<AppDataProviderProps> = ({ children }) => {
  const { showToast: triggerToast } = useToast();

  const [dbStatus, setDbStatus] = useState<string>('กำลังตรวจสอบ...');
  const [cashflowGroups, setCashflowGroups] = useState<CashflowGroup[]>([]);
  const {
    dayTypes,
    setDayTypes,
    dayNotes,
    setDayNotes,
    dayTypeConfig,
    setDayTypeConfig,
    handleDayTypeChange,
    handleDayNoteChange,
    handleDayTypeConfigChange,
    handleAddDayType,
    handleDeleteDayType,
    handleReorderDayTypes,
  } = useDayTypes();

  // 1. Categories Hook
  const {
    categories,
    setCategories,
    handleCategoryChange: _handleCategoryChange,
    handleAddCategory,
    handleDeleteCategory: _handleDeleteCategory,
    handleReorderCategories,
    loadGroups,
  } = useCategories(DEFAULT_CATEGORIES, setCashflowGroups);

  const {
    handleUpdateCashflowGroup,
    handleAddCashflowGroup,
    handleDeleteCashflowGroup,
    handleReorderCashflowGroups,
  } = useCashflowGroups({ cashflowGroups, setCashflowGroups, categories, loadGroups });

  // 2. Transaction Data Hook
  const {
    transactions,
    summaryData,
    masterPeriods,
    totalCount,
    frequentItems,
    isProcessing: isTxProcessing,
    isBootstrapping,
    setIsProcessing: setTxProcessing,
    loadData,
    prefetchData,
    rowsRange,
    loadAnalytics,
    bootstrap,
    saveToDb,
    handleSaveTransaction,
    handleUpdateTransaction,
    handleDeleteTransaction,
    handleMoveTransactions,
    handleDeleteMonth,
    handleDeleteAllData,
    refreshData,
  } = useTransactionData({
    categories,
    setCategories,
    setDayTypes,
    setDayNotes,
    setDayTypeConfig,
    setDbStatus,
    setCashflowGroups,
  });

  // 3. CSV Import Hook
  const {
    importPreview,
    setImportPreview,
    isProcessing: isCsvProcessing,
    fileInputRef,
    handleFileUpload,
    confirmImport,
  } = useImportCSV({
    categories,
    cashflowGroups,
    dayTypes,
    setDayTypes,
    dayTypeConfig,
    setDayTypeConfig,
    setCategories,
    saveToDb,
  });

  // 4. Data Loading for Period
  const [isFetchingPeriod, setIsFetchingPeriod] = useState<boolean>(false);
  const beginPeriodLoad = useMemo(() => latestOnly(), []);
  const loadPeriodData = useCallback(async (period: string) => {
    const isCurrent = beginPeriodLoad();
    setIsFetchingPeriod(true);
    const { startDate, endDate, fetchStartDate } = getPeriodDateRange(period);
    try {
      // both loaders handle their own errors (offline status / no summary), so this never rejects
      await Promise.all([
        loadAnalytics(startDate, endDate),
        loadData(fetchStartDate || startDate, rowsFetchEnd(period, endDate))
      ]);
    } finally {
      // an older request finishing must not switch the spinner off while the newer one is still loading
      if (isCurrent()) {
        setIsFetchingPeriod(false);
        // the next month/cycle is the likely next click and isn't in this window (only 3 back are): fetch it now
        if (isSingleUnitPeriod(period)) {
          const nextPeriod = `${isCyclePeriod(period) ? CYCLE_PREFIX : ''}${shiftMonth(stripCycle(period), 1)}`;
          const next = getPeriodDateRange(nextPeriod);
          prefetchData(next.fetchStartDate || next.startDate, rowsFetchEnd(nextPeriod, next.endDate));
        }
      }
    }
  }, [loadAnalytics, loadData, prefetchData, beginPeriodLoad]);

  // Bootstrap once on mount
  const hasBootstrapped = useRef(false);
  useEffect(() => {
    if (!hasBootstrapped.current) {
      hasBootstrapped.current = true;
      bootstrap();
    }
  }, [bootstrap]);

  // Handlers
  const handleSaveBatch = useCallback(async (finalItems: TransactionPayload[]) => {
    setTxProcessing(true);
    try {
      await saveToDb(finalItems);
      await refreshData();
      triggerToast('ทำรายการสำเร็จ!', 'success');
    } catch (err) {
      // saveToDb already toasted; rethrow so BatchAddModal keeps the cart and shows the error inline
      console.error(err);
      throw err;
    } finally {
      setTxProcessing(false);
    }
  }, [saveToDb, refreshData, setTxProcessing, triggerToast]);

  const handleCategoryChange = useCallback(
    (catId: string, field: string, value: unknown) => _handleCategoryChange(catId, field, value),
    [_handleCategoryChange]
  );

  const handleDeleteCategory = useCallback(
    (id: string) => _handleDeleteCategory(id, transactions),
    [transactions, _handleDeleteCategory]
  );

  const isProcessing = isTxProcessing || isCsvProcessing || isFetchingPeriod || isBootstrapping;

  // How far a group's category shades spread (Settings slider). While the slider is dragged the draft drives the
  // colours live; letting go saves it.
  const [savedShade, updateShade] = useJsonSetting('category_shade_strength', parseShadeStrength);
  const [draftShade, setDraftShade] = useState<number | null>(null);
  const categoryShadeStrength = draftShade ?? savedShade;
  const previewCategoryShade = useCallback((n: number) => setDraftShade(parseShadeStrength(n)), []);
  const saveCategoryShade = useCallback(async (n: number) => {
    const next = parseShadeStrength(n);
    const ok = await updateShade(() => next);
    setDraftShade(null);
    if (!ok) triggerToast('บันทึกความต่างของสีไม่สำเร็จ', 'error');
    return ok;
  }, [updateShade, triggerToast]);

  // Views see each category in its group's shade; the hooks above keep (and save) the stored colour untouched.
  const displayCategories = useMemo(
    () => withGroupColors(categories, cashflowGroups, categoryShadeStrength),
    [categories, cashflowGroups, categoryShadeStrength],
  );

  const value: AppDataContextValue = {
    transactions,
    categories: displayCategories,
    setCategories,
    cashflowGroups,
    setCashflowGroups,
    dayTypes,
    setDayTypes,
    dayTypeConfig,
    setDayTypeConfig,
    frequentItems,
    summaryData,
    dbStatus,
    isProcessing,
    isCsvProcessing,
    importPreview,
    setImportPreview,
    fileInputRef,
    masterPeriods,
    totalCount,
    refreshData,
    loadPeriodData,
    rowsRange,
    handleSaveTransaction,
    handleUpdateTransaction,
    handleDeleteTransaction,
    handleMoveTransactions,
    handleDeleteMonth,
    handleDeleteAllData,
    handleSaveBatch,
    handleFileUpload,
    confirmImport,
    handleCategoryChange,
    handleDeleteCategory,
    handleAddCategory,
    handleReorderCategories,
    handleDayTypeChange,
    dayNotes,
    handleDayNoteChange,
    handleDayTypeConfigChange,
    handleAddDayType,
    handleDeleteDayType,
    handleReorderDayTypes,
    handleUpdateCashflowGroup,
    handleAddCashflowGroup,
    handleDeleteCashflowGroup,
    handleReorderCashflowGroups,
    categoryShadeStrength,
    previewCategoryShade,
    saveCategoryShade,
  };

  return (
    <AppDataContext value={value}>
      {children}
    </AppDataContext>
  );
};

export const useAppData = (): AppDataContextValue => {
  const context = use(AppDataContext);
  if (!context) {
    throw new Error('useAppData must be used within an AppDataProvider');
  }
  return context;
};
