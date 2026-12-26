// src/hooks/useTransactionData.ts
import { useState, useCallback, useMemo, useRef } from 'react';
import { parseDateStrToObj } from '../utils/dateHelpers';
import { latestOnly } from '../utils/latestOnly';
import { shiftMonth } from '../utils/payCycle';
import { getThaiMonth, formatThaiDateShort } from '../utils/formatters';
import {
  calendarService,
  categoryService,
  groupService,
  dayTypeService,
  transactionService,
  analyticsService
} from '../services/api';
import { useToast } from '../context/ToastContext';
import { Category, CashflowGroup, DashboardAnalytics, DayNote, DayType, FrequentItem, TransactionDisplay, TransactionPayload } from '../types';

// Same-date rows keep the order they arrived in: the API already sends (date, created_at, rowid) order, the
// response has no created_at to re-sort by, and the id is a random UUID — so it must not be used as a tie-break.
// Array.prototype.sort is stable, which is what keeps the entry order.
export const sortTransactions = (dataArr: TransactionDisplay[]): TransactionDisplay[] =>
  [...dataArr].sort((a, b) => (parseDateStrToObj(a.date)?.getTime() || 0) - (parseDateStrToObj(b.date)?.getTime() || 0));

export interface UseTransactionDataProps {
  categories: Category[];
  setCategories: React.Dispatch<React.SetStateAction<Category[]>>;
  setDayTypes: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  setDayNotes: React.Dispatch<React.SetStateAction<Record<string, DayNote>>>;
  setDayTypeConfig: React.Dispatch<React.SetStateAction<DayType[]>>;
  setDbStatus: React.Dispatch<React.SetStateAction<string>>;
  setCashflowGroups: React.Dispatch<React.SetStateAction<CashflowGroup[]>>;
}

export default function useTransactionData({
  categories,
  setCategories,
  setDayTypes,
  setDayNotes,
  setDayTypeConfig,
  setDbStatus,
  setCashflowGroups
}: UseTransactionDataProps) {
  const [transactions, setTransactions] = useState<TransactionDisplay[]>([]);
  const [summaryData, setSummaryData] = useState<DashboardAnalytics | null>(null); // Aggregated analytics from backend
  const [totalCount, setTotalCount] = useState(0); // every active transaction in the DB, not just the loaded window
  const [masterPeriods, setMasterPeriods] = useState<string[]>([]); // List of all months with data
  const [frequentItems, setFrequentItems] = useState<FrequentItem[]>([]); // All-time frequent transactions
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(true);
  // The window being shown, kept in refs: refreshData is captured by toast buttons ("เลิกทำ") and awaited
  // callbacks, so reading state there reloaded whatever window was current when they were created.
  const dataRange = useRef<{ start: string | null; end: string | null }>({ start: null, end: null });
  const analyticsRange = useRef<{ start: string | null; end: string | null }>({ start: null, end: null });
  // A slow earlier response (e.g. "ALL") must not overwrite the window the user picked afterwards
  const beginDataLoad = useMemo(() => latestOnly(), []);
  const beginAnalyticsLoad = useMemo(() => latestOnly(), []);
  // the date window `transactions` holds right now (null = not loaded yet; null bounds = everything)
  const [rowsRange, setRowsRange] = useState<{ start: string | null; end: string | null } | null>(null);
  // one window fetched ahead (the next month/cycle), used once by loadData and re-fetched by refreshData
  const prefetched = useRef<{ key: string; start: string | null; end: string | null; rows: Promise<TransactionDisplay[]> } | null>(null);
  const { showToast } = useToast();

  /**
   * Loads raw transactions for a specific window
   */
  const loadData = useCallback(
    async (startDate: string | null, endDate: string | null) => {
      dataRange.current = { start: startDate, end: endDate };
      const isCurrent = beginDataLoad();
      const key = `${startDate}|${endDate}`;
      const hit = prefetched.current?.key === key ? prefetched.current.rows : null;
      prefetched.current = null;
      if (hit) {
        // show the prefetched window at once, then the fresh fetch below replaces it (an edit made since stays correct)
        const rows = await hit.catch(() => null);
        if (rows && isCurrent()) {
          setTransactions(sortTransactions(rows));
          setRowsRange({ start: startDate, end: endDate });
        }
      }
      try {
        // no "loading" status here: it fired on every period change and made the header badges flicker
        const txData = await transactionService.getAll(startDate || undefined, endDate || undefined);
        if (!isCurrent()) return;
        setTransactions(sortTransactions(txData));
        setRowsRange({ start: startDate, end: endDate });
        setDbStatus('Online (SQLite3)');
      } catch (err) {
        if (!isCurrent()) return;
        console.error(err);
        setTransactions([]);
        setRowsRange({ start: startDate, end: endDate });
        setDbStatus('Offline (Database Error)');
      }
    },
    [setDbStatus, beginDataLoad]
  );

  /** Fetch a window in the background so the next loadData of exactly that window draws without waiting */
  const prefetchData = useCallback((startDate: string | null, endDate: string | null) => {
    const key = `${startDate}|${endDate}`;
    if (prefetched.current?.key === key) return;
    const rows = transactionService.getAll(startDate || undefined, endDate || undefined);
    rows.catch(() => {}); // a failed prefetch just means the normal fetch waits
    prefetched.current = { key, start: startDate, end: endDate, rows };
  }, []);

  /**
   * Loads aggregated analytics summary for a window
   */
  const loadAnalytics = useCallback(
    async (startDate: string | null, endDate: string | null) => {
      analyticsRange.current = { start: startDate, end: endDate };
      const isCurrent = beginAnalyticsLoad();
      try {
        const data = await analyticsService.getDashboardData(
          startDate || undefined,
          endDate || undefined
        );
        if (isCurrent()) setSummaryData(data);
      } catch (err) {
        console.error('Failed to load analytics:', err);
        // the previous window's summary must not be shown under the new period (useAnalytics falls back to the rows)
        if (isCurrent()) setSummaryData(null);
      }
    },
    [beginAnalyticsLoad]
  );

  const refreshData = useCallback(async () => {
    // data changed: the window fetched ahead is stale, fetch it again
    const ahead = prefetched.current;
    prefetched.current = null;
    if (ahead) prefetchData(ahead.start, ahead.end);
    try {
      await Promise.all([
        loadData(dataRange.current.start, dataRange.current.end),
        loadAnalytics(analyticsRange.current.start, analyticsRange.current.end),
        transactionService.getFrequentItems().then(setFrequentItems),
        transactionService.getPeriods().then(setMasterPeriods),
        transactionService.getCount().then(r => setTotalCount(r.count))
      ]);
    } catch (err) {
      console.error('Refresh failed', err);
    }
  }, [loadData, loadAnalytics, prefetchData]);

  /**
   * Initial bootstrap of master data
   */
  const bootstrap = useCallback(async () => {
    setIsBootstrapping(true);
    try { // every step catches its own failure, so one broken list never blocks the others
      // 1. Periods & Frequent Items (Master Lists)
      try {
        const [periods, frequent, total] = await Promise.all([
          transactionService.getPeriods(),
          transactionService.getFrequentItems(),
          transactionService.getCount()
        ]);
        setMasterPeriods(periods);
        setTotalCount(total.count);
        setFrequentItems(frequent);
      } catch (err) {
        console.error('Master lists load failed:', err);
      }

      // 2. Groups
      try {
        const groups = await groupService.getAll();
        if (groups?.length) setCashflowGroups(groups);
      } catch (err) {
        console.error('Groups load failed:', err);
      }

      // 3. Categories
      try {
        const cats = await categoryService.getAll();
        if (cats?.length) {
          setCategories(
            cats.map((c): Category => ({
              id: c.id,
              name: c.name,
              icon: c.icon,
              color: c.color,
              cashflowGroup: c.cashflow_group_id,
              type: c.group_type,
              allocation_type: c.allocation_type,
              order_index: c.order_index || 0
            }))
          );
        }
      } catch (err) {
        console.error('Categories load failed:', err);
      }

      // 4. Day Types
      try {
        const dtData = await dayTypeService.getAll();
        if (dtData?.length) setDayTypeConfig(dtData);
      } catch (err) {
        console.error('DayTypes load failed:', err);
      }

      // 5. Calendar Usage
      try {
        const calData = await calendarService.getAll();
        const usage: Record<string, string> = {};
        const notes: Record<string, DayNote> = {};
        calData.forEach(row => {
          usage[row.date] = row.type_id;
          if (row.note) notes[row.date] = { text: row.note, icon: row.note_icon || '' };
        });
        setDayTypes(usage);
        setDayNotes(notes);
      } catch (err) {
        console.error('Calendar load failed:', err);
      }
    } finally {
      setIsBootstrapping(false);
    }
  }, [setCategories, setDayTypes, setDayNotes, setDayTypeConfig, setCashflowGroups]);

  const saveToDb = useCallback(
    async (items: TransactionPayload | TransactionPayload[]) => {
      try {
        const res = await transactionService.save(items);
        return res;
      } catch (err) {
        showToast('บันทึกไม่สำเร็จ: ' + (err as Error).message, 'error');
        throw err;
      }
    },
    [showToast]
  );

  const handleSaveTransaction = useCallback(
    async (item: TransactionPayload) => {
      await saveToDb([item]);
      await refreshData();
    },
    [saveToDb, refreshData]
  );

  const handleUpdateTransaction = useCallback(
    async (id: string, field: string, value: unknown) => {
      const itemIndex = transactions.findIndex(t => t.id === id);
      if (itemIndex > -1) {
        const item = transactions[itemIndex];
        const updatedItem: TransactionDisplay & { category_icon?: string | null } = { ...item, [field]: value };

        if (field === 'category_id') {
          const catObj = (categories || []).find(c => c.id === value);
          if (catObj) {
            updatedItem.category = catObj.name;
            updatedItem.category_icon = catObj.icon;
            if (catObj.type === 'income') {
              updatedItem.allocation_type = null;
            } else if (catObj.allocation_type) {
              updatedItem.allocation_type = catObj.allocation_type;
            }
          }
        }

        // 1. Optimistic UI Update
        const newTransactions = [...transactions];
        newTransactions[itemIndex] = updatedItem;
        setTransactions(sortTransactions(newTransactions));

        // 2. Background Sync
        try {
          await saveToDb(updatedItem);
          await refreshData();
          return true;
        } catch (err) {
          console.error('Update failed:', err);
          // Undo only what this edit changed (a category brings its name/icon/allocation), and only while the row still holds it
          const undo = Object.fromEntries(Object.keys(updatedItem)
            .filter(k => updatedItem[k as keyof TransactionDisplay] !== item[k as keyof TransactionDisplay])
            .map(k => [k, item[k as keyof TransactionDisplay]]));
          setTransactions(prev => sortTransactions(prev.map(t =>
            t.id === id && t[field as keyof typeof t] === value ? { ...t, ...undo } : t)));
          return false;
        }
      }
      return false;
    },
    [transactions, categories, saveToDb, refreshData]
  );

  // Deletes are soft (is_deleted = 1) and upsert-by-id revives a row, so undo = save the
  // snapshot back. Confirmation is the caller's ConfirmDeleteButton / useConfirmTimeout.
  const offerUndo = useCallback(
    (message: string, snapshot: TransactionDisplay[]) => {
      if (snapshot.length === 0) return;
      showToast(message, 'info', {
        label: 'เลิกทำ',
        onClick: async () => {
          try {
            await transactionService.save(snapshot);
            await refreshData();
            showToast(`กู้คืน ${snapshot.length} รายการแล้ว`, 'success');
          } catch (err) {
            showToast('กู้คืนไม่สำเร็จ: ' + (err as Error).message, 'error');
          }
        },
      });
    },
    [refreshData, showToast]
  );

  const handleDeleteTransaction = useCallback(
    async (id: string) => {
      const snapshot = transactions.filter(t => t.id === id);
      try {
        await transactionService.deleteById(id);
        await refreshData();
        const label = snapshot[0]?.description || snapshot[0]?.category || 'รายการ';
        offerUndo(`ลบ "${label}" แล้ว`, snapshot);
      } catch (err) {
        showToast('เกิดข้อผิดพลาดในการลบข้อมูล: ' + (err as Error).message, 'error');
      }
    },
    [transactions, refreshData, showToast, offerUndo]
  );

  // Ledger "move to another day": one save for every row, undo = save the old dates back
  const handleMoveTransactions = useCallback(
    async (moves: { id: string; date: string }[]): Promise<boolean> => {
      const target = new Map(moves.map(m => [m.id, m.date]));
      const snapshot = transactions.filter(t => target.has(t.id) && target.get(t.id) !== t.date);
      if (snapshot.length === 0) return true;
      const moved = snapshot.map(t => ({ ...t, date: target.get(t.id)! }));
      setTransactions(prev => sortTransactions(prev.map(t => (target.has(t.id) ? { ...t, date: target.get(t.id)! } : t))));
      try {
        await saveToDb(moved);
        await refreshData();
        const dates = [...new Set(moved.map(t => t.date))];
        const where = dates.length === 1 ? formatThaiDateShort(dates[0]) : 'วันใหม่';
        const what = snapshot.length === 1 ? `"${snapshot[0].description || snapshot[0].category || 'รายการ'}"` : `${snapshot.length} รายการ`;
        offerUndo(`ย้าย ${what} ไป ${where} แล้ว`, snapshot);
        return true;
      } catch (err) {
        console.error('Move failed:', err);
        // put back only rows still holding this move's date (a newer edit stays)
        const before = new Map(snapshot.map(t => [t.id, t.date]));
        setTransactions(prev => sortTransactions(prev.map(t =>
          before.has(t.id) && t.date === target.get(t.id) ? { ...t, date: before.get(t.id)! } : t)));
        return false;
      }
    },
    [transactions, saveToDb, refreshData, offerUndo]
  );

  const handleDeleteMonth = useCallback(
    async (isoMonth: string): Promise<boolean> => {
      if (!isoMonth.match(/^\d{4}-\d{2}$/)) return false;
      setIsProcessing(true);
      try {
        // Snapshot from the DB (state may be filtered to another range) so undo restores everything
        const next = shiftMonth(isoMonth, 1);
        const lastDay = new Date(Number(next.slice(0, 4)), Number(next.slice(5, 7)) - 1, 0).getDate();
        const snapshot = await transactionService.getAll(`${isoMonth}-01`, `${isoMonth}-${String(lastDay).padStart(2, '0')}`);
        await transactionService.deleteMonth(isoMonth);
        await refreshData();
        offerUndo(`ลบข้อมูลเดือน ${getThaiMonth(isoMonth)} แล้ว (${snapshot.length} รายการ)`, snapshot);
        return true;
      } catch (err) {
        showToast('เกิดข้อผิดพลาดในการลบข้อมูล: ' + (err as Error).message, 'error');
        return false;
      } finally {
        setIsProcessing(false);
      }
    },
    [refreshData, showToast, offerUndo]
  );

  const handleDeleteAllData = useCallback(
    async () => {
      setIsProcessing(true);
      try {
        await transactionService.resetAll();
        showToast('ล้างข้อมูลทั้งหมดเรียบร้อยแล้ว', 'success');
        setTimeout(() => {
          window.location.reload();
        }, 1000);
      } catch (err) {
        showToast('ล้างข้อมูลไม่สำเร็จ: ' + (err as Error).message, 'error');
      } finally {
        setIsProcessing(false);
      }
    },
    [showToast]
  );

  return {
    transactions,
    summaryData,
    masterPeriods,
    totalCount,
    frequentItems,
    isProcessing,
    isBootstrapping,
    setIsProcessing,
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
    refreshData
  };
}
