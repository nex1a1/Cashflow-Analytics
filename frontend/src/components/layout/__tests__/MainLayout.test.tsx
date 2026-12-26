// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import MainLayout from '../MainLayout';
import '@/test-utils/dom'; // enables React's act() environment

// MainLayout is the one place that connects the contexts to the views and modals, so this checks the wiring only:
// every child is a stub that records the props it was given, and the three contexts are plain holders.
const h = vi.hoisted(() => {
  const state = {
    props: {} as Record<string, any>,
    ui: {} as Record<string, any>,
    data: {} as Record<string, any>,
    filter: {} as Record<string, any>,
    toast: { toast: null as unknown, showToast: null as unknown as (...a: unknown[]) => void },
    /** the stored settings (portfolio_enabled, overview_mode): current values, the parsers MainLayout gave, and every update it asked for */
    flags: {} as Record<string, unknown>,
    parsers: {} as Record<string, (raw: unknown) => unknown>,
    updates: [] as [string, unknown][],
  };
  /** Factory for a module whose default export is a component that records its props and renders a marker. */
  const stub = (name: string) => async () => {
    const React = await import('react');
    return { default: (p: Record<string, unknown>) => { state.props[name] = p; return React.createElement('div', { 'data-stub': name }); } };
  };
  return Object.assign(state, { stub });
});

vi.mock('@/context/ToastContext', () => ({ useToast: () => h.toast }));
vi.mock('@/context/AppUIContext', () => ({ useAppUI: () => h.ui }));
vi.mock('@/context/AppDataContext', () => ({ useAppData: () => h.data }));
vi.mock('@/context/AppFilterContext', () => ({ useAppFilter: () => h.filter }));

vi.mock('@/hooks/useJsonSetting', () => ({
  default: (key: string, parse: (raw: unknown) => unknown) => {
    h.parsers[key] = parse;
    return [key in h.flags ? h.flags[key] : parse(undefined), (change: (cur: unknown) => unknown) => { h.updates.push([key, change(key in h.flags ? h.flags[key] : true)]); return Promise.resolve(true); }, true];
  },
}));
vi.mock('@/components/layout/AppHeader', h.stub('AppHeader'));
vi.mock('@/components/shared/AppToast', h.stub('AppToast'));
vi.mock('@/views/Dashboard/DashboardTab', h.stub('Dashboard'));
vi.mock('@/views/Kakeibo', h.stub('Kakeibo'));
vi.mock('@/views/Calendar', h.stub('Calendar'));
vi.mock('@/views/Ledger/index', h.stub('Ledger'));
vi.mock('@/views/Settings', h.stub('Settings'));
vi.mock('@/views/Portfolio', h.stub('Portfolio'));
vi.mock('@/components/modals/BatchAddModal/index', h.stub('BatchAddModal'));
vi.mock('@/components/modals/ExportModal', h.stub('ExportModal'));
vi.mock('@/components/modals/ImportGuideModal', h.stub('ImportGuideModal'));
vi.mock('@/components/modals/ImportPreviewModal', h.stub('ImportPreviewModal'));

const groups = [{ id: 'g1', name: 'กลุ่มทดสอบ', type: 'expense' }];
const categories = [
  { id: 'c-inc', name: 'เงินเดือน', type: 'income' },
  { id: 'c-food', name: 'ค่ากิน', type: 'expense' },
];
const dayTypes = { '2026-10-07': 'dt-hol' };
const dayTypeConfig = [{ id: 'dt-work', name: 'workday', label: 'วันทำงาน', color: '#10B981' }];
const transactions = [{ id: 't1', date: '2026-10-07', category: 'ค่ากิน', amount: 50 }];
const groupedOptions = { yearsMap: { 2026: ['2026-10'] }, sortedYears: [2026] };
const getFilterLabel = () => 'ต.ค. 2026';

/** Every data function the layout forwards is a distinct spy, so a swapped pair is detectable. */
const fn = () => vi.fn();
const dataFns = [
  'setCashflowGroups', 'refreshData', 'setImportPreview', 'handleSaveTransaction', 'handleUpdateTransaction', 'handleDeleteTransaction',
  'handleDeleteAllData', 'handleSaveBatch', 'handleFileUpload', 'confirmImport', 'handleCategoryChange', 'handleDeleteCategory',
  'handleAddCategory', 'handleReorderCategories', 'handleDayTypeChange', 'handleDayNoteChange', 'handleDayTypeConfigChange', 'handleAddDayType',
  'handleDeleteDayType', 'handleReorderDayTypes', 'handleUpdateCashflowGroup', 'handleAddCashflowGroup', 'handleDeleteCashflowGroup', 'handleReorderCashflowGroups',
];
const uiFns = [
  'setActiveTab', 'setShowAddModal', 'setShowExportModal', 'setShowImportGuide', 'setAddForm', 'handleOpenAddModal', 'setHideFixedExpenses',
  'setHideWantExpenses', 'setDashboardCategory', 'setChartGroupBy', 'setTopXLimit',
];
const filterFns = [
  'setFilterPeriod', 'setSearchQuery', 'clearFilters', 'setAdvancedFilterCategory', 'setAdvancedFilterGroup', 'setAdvancedFilterDate', 'setTypeFilter',
  'setAllocationFilter', 'setMinAmount', 'setMaxAmount', 'setDayTypeFilter',
];

function reset(tab = 'insights') {
  h.props = {};
  h.flags = {};
  h.updates = [];
  h.toast = { toast: { show: true, message: 'x' }, showToast: vi.fn() };
  h.ui = {
    activeTab: tab, showAddModal: false, showExportModal: false, showImportGuide: false,
    addForm: { type: 'savings', date: '2026-10-09', category: 'c-food', assetId: 'a1', side: 'sell' },
    hideFixedExpenses: true, hideWantExpenses: false, dashboardCategory: 'c-food', chartGroupBy: 'week', topXLimit: 7,
    ...Object.fromEntries(uiFns.map(k => [k, fn()])),
  };
  h.data = {
    transactions, totalCount: 321, categories, cashflowGroups: groups, dayTypes, dayTypeConfig, frequentItems: [{ categoryId: 'c-food' }],
    dbStatus: 'online', isProcessing: true, isCsvProcessing: true, importPreview: { rows: [1] }, fileInputRef: { current: null }, dayNotes: { '2026-10-07': { text: 'n', icon: '' } },
    ...Object.fromEntries(dataFns.map(k => [k, fn()])),
  };
  h.filter = {
    filterPeriod: '2026-10', groupedOptions, rawAvailableMonths: ['2026-10'], isReadOnlyView: true, searchQuery: 'กาแฟ', isFilterActive: true,
    displayTransactions: [{ id: 'd1' }], allDatesInPeriod: ['2026-10-07'], availableDatesInPeriod: ['2026-10-07'],
    advancedFilterCategory: 'ALL', advancedFilterGroup: 'g1', advancedFilterDate: 'ALL', typeFilter: 'expense', allocationFilter: 'need',
    minAmount: '1', maxAmount: '9', dayTypeFilter: 'WEEKEND', activeCashflowGroupIds: ['g1'], activeCategoryNames: ['ค่ากิน'], getFilterLabel,
    ...Object.fromEntries(filterFns.map(k => [k, fn()])),
  };
}

let root: Root | null = null;
let container: HTMLElement | null = null;
/** Every view but the dashboard, and every modal, is lazy: let those imports and React's retry finish. */
const settle = () => act(async () => {
  await Promise.all([
    import('@/views/Dashboard/DashboardTab'), import('@/views/Kakeibo'), import('@/views/Calendar'), import('@/views/Ledger/index'), import('@/views/Settings'), import('@/views/Portfolio'),
    import('@/components/modals/BatchAddModal/index'), import('@/components/modals/ExportModal'),
    import('@/components/modals/ImportGuideModal'), import('@/components/modals/ImportPreviewModal'),
  ]);
  await new Promise(r => setTimeout(r, 0));
});
const mount = async () => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<MainLayout />));
  await settle();
};

beforeEach(() => reset());
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null; container = null;
  document.body.innerHTML = '';
});

describe('MainLayout — header', () => {

  it('the quick-add button opens the add modal on an expense dated today, with the first expense category and no asset', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 2, 4, 9, 0));
    await mount();
    act(() => h.props.AppHeader.onClickAddQuick());
    expect(h.ui.setShowAddModal).toHaveBeenCalledWith(true);
    const updater = h.ui.setAddForm.mock.calls[0][0] as (p: Record<string, unknown>) => Record<string, unknown>;
    expect(updater({ type: 'savings', date: '1999-01-01', category: 'x', assetId: 'a1', side: 'sell', keep: 'me' })).toEqual({
      type: 'expense', date: '2026-03-04', category: 'ค่ากิน', assetId: undefined, side: undefined, keep: 'me',
    });
    vi.useRealTimers();
  });

  it('quick-add with no expense category leaves the category empty', async () => {
    h.data.categories = [categories[0]];
    await mount();
    act(() => h.props.AppHeader.onClickAddQuick());
    const updater = h.ui.setAddForm.mock.calls[0][0] as (p: Record<string, unknown>) => Record<string, unknown>;
    expect(updater({}).category).toBe('');
  });
});

describe('MainLayout — modals', () => {

  it('the export modal gets the data it writes into the file — including the groups — and the period it starts on', async () => {
    h.ui.showExportModal = true;
    await mount();
    expect(h.props.ExportModal).toMatchObject({
      isOpen: true, transactions, categories, cashflowGroups: groups, dayTypes, dayTypeConfig, groupedOptions, getFilterLabel, initialPeriod: '2026-10',
    });
    h.props.ExportModal.onClose();
    expect(h.ui.setShowExportModal).toHaveBeenCalledWith(false);
  });

  it('confirming an import refreshes, announces success and jumps to the ledger — only once the import succeeded', async () => {
    await mount();
    h.props.ImportPreviewModal.confirmImport();
    expect(h.data.confirmImport).toHaveBeenCalledTimes(1);
    expect(h.data.refreshData).not.toHaveBeenCalled(); // nothing yet: the import has not reported success
    expect(h.ui.setActiveTab).not.toHaveBeenCalled();

    const { onSuccess } = h.data.confirmImport.mock.calls[0][0];
    onSuccess();
    expect(h.data.refreshData).toHaveBeenCalledTimes(1);
    expect(h.toast.showToast).toHaveBeenCalledWith('ทำรายการสำเร็จ!', 'success');
    expect(h.ui.setActiveTab).toHaveBeenCalledWith('ledger');
  });
});

describe('MainLayout — the portfolio tab can be switched off', () => {

  it('switching the portfolio off or on stores portfolio_enabled, and only that', async () => {
    reset('settings');
    await mount();
    act(() => { h.props.Settings.onPortfolioEnabledChange(false); });
    act(() => { h.props.Settings.onPortfolioEnabledChange(true); });
    expect(h.updates).toEqual([['portfolio_enabled', false], ['portfolio_enabled', true]]);
  });

  it('a saved false (or the text false) means off; anything else, including nothing, means on', async () => {
    await mount();
    const parse = h.parsers.portfolio_enabled;
    expect([false, 'false'].map(parse)).toEqual([false, false]);
    expect([undefined, null, true, 'true', 0, '', {}].map(parse)).toEqual([true, true, true, true, true, true, true]);
  });

});
