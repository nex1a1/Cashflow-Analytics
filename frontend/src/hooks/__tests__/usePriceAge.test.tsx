// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@/test-utils/renderHook';
import usePriceAge from '../usePriceAge';

afterEach(() => { vi.useRealTimers(); });

describe('usePriceAge', () => {
  it('turns stale by itself 24 h after the last check, with no other re-render', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T03:00:00Z'));
    const { result, unmount } = renderHook(() => usePriceAge('2026-12-24T18:00:00Z', '2026-12-27T03:00:00Z'));
    expect(result.current!.stale).toBe(false); // an old market time is fine: it was checked just now
    await act(async () => { await vi.advanceTimersByTimeAsync(23 * 3_600_000); });
    expect(result.current!.stale).toBe(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(3_600_000 + 1000); });
    expect(result.current!.stale).toBe(true);
    unmount();
  });
});
