import { useEffect, useState } from 'react';
import { describePriceAge, STALE_AFTER_MS, type PriceAge } from '@/utils/portfolioHelpers';

/** describePriceAge against the live clock: re-renders by itself when the price turns stale, even if nothing else changes. */
export default function usePriceAge(priceAt: string | null, checkedAt?: string | null): PriceAge | null {
  'use no memo'; // the clock read must run on every render
  const [, setTick] = useState(0);
  const age = describePriceAge(priceAt, Date.now(), checkedAt);
  const fresh = age !== null && !age.stale;
  useEffect(() => {
    if (!fresh) return;
    const checked = Date.parse(checkedAt ?? '');
    const since = Number.isNaN(checked) ? Date.parse(priceAt ?? '') : checked;
    const id = setTimeout(() => setTick(t => t + 1), since + STALE_AFTER_MS - Date.now() + 1000);
    return () => clearTimeout(id);
  }, [fresh, priceAt, checkedAt]);
  return age;
}
