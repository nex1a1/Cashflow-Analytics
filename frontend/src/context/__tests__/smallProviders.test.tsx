// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act } from 'react';
import { renderHook } from '@/test-utils/renderHook';
import { AppUIProvider, useAppUI } from '../AppUIContext';
import { ToastProvider, useToast } from '../ToastContext';
import { STORAGE_KEYS } from '../../constants';

const ui = ({ children }: { children: React.ReactNode }) => <AppUIProvider>{children}</AppUIProvider>;
const toastWrap = ({ children }: { children: React.ReactNode }) => <ToastProvider>{children}</ToastProvider>;

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('AppUIContext', () => {
  beforeEach(() => localStorage.clear());

  it.each([
    [null, null, 'insights'],
    ['dashboard', null, 'insights'],
    ['items', null, 'insights'],
    ['insights', 'calendar', 'calendar'],
    ['insights', 'insights', 'insights'],
    ['ledger', 'calendar', 'ledger'],
    ['portfolio', null, 'portfolio'],
  ])('stored tab %s (legacy mode %s) opens %s, and the legacy key is removed', (stored, mode, expected) => {
    if (stored) localStorage.setItem(STORAGE_KEYS.ACTIVE_TAB, stored);
    if (mode) localStorage.setItem(STORAGE_KEYS.INSIGHTS_MODE, mode);
    const { result } = renderHook(() => useAppUI(), ui);
    expect(result.current.activeTab).toBe(expected);
    expect(localStorage.getItem(STORAGE_KEYS.INSIGHTS_MODE)).toBeNull();
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB)).toBe(expected);
  });

  it('changing tab is remembered', () => {
    const { result } = renderHook(() => useAppUI(), ui);
    act(() => result.current.setActiveTab('ledger'));
    expect(localStorage.getItem(STORAGE_KEYS.ACTIVE_TAB)).toBe('ledger');
  });

  it('opening the add modal resets the form for a date and type, keeping other fields', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 9, 9, 12));
    const { result } = renderHook(() => useAppUI(), ui);
    act(() => result.current.setAddForm({ ...result.current.addForm, description: 'ค้าง', amount: '99', assetId: 'a1', side: 'sell', extra: 'x' } as never));
    act(() => result.current.handleOpenAddModal('2026-10-01', 'income'));
    expect(result.current.showAddModal).toBe(true);
    expect(result.current.addForm).toMatchObject({ date: '2026-10-01', type: 'income', category: '', description: '', amount: '', assetId: undefined, side: undefined, extra: 'x' });
    act(() => result.current.handleOpenAddModal());
    expect(result.current.addForm).toMatchObject({ date: '2026-10-09', type: 'expense' });
  });

  it('opening a trade fills asset and side on a fresh savings form', () => {
    const { result } = renderHook(() => useAppUI(), ui);
    act(() => result.current.handleOpenTradeModal('gold', 'sell'));
    expect(result.current.showAddModal).toBe(true);
    expect(result.current.addForm).toMatchObject({ type: 'savings', assetId: 'gold', side: 'sell', amount: '' });
  });

});

describe('ToastContext', () => {

  it('a toast hides after 3s; one with an action stays 8s', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { result } = renderHook(() => useToast(), toastWrap);
    act(() => result.current.showToast('บันทึกแล้ว'));
    expect(result.current.toast).toMatchObject({ visible: true, message: 'บันทึกแล้ว', type: 'success' });
    act(() => { vi.advanceTimersByTime(2999); });
    expect(result.current.toast.visible).toBe(true);
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.toast.visible).toBe(false);

    const action = { label: 'เลิกทำ', onClick: vi.fn() };
    act(() => result.current.showToast('ลบแล้ว', 'info', action));
    act(() => { vi.advanceTimersByTime(7999); });
    expect(result.current.toast).toMatchObject({ visible: true, action });
    act(() => { vi.advanceTimersByTime(1); });
    expect(result.current.toast.visible).toBe(false);
    expect(result.current.toast.action).toBeUndefined();
  });

});
