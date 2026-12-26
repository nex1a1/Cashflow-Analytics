import { useEffect, useState } from 'react';
import { usageService, type UsageCounts } from '@/services/api';

/** How much each category and day type is used, over all time; re-read when `rows` changes. null until loaded (or when the server can't say). */
export function useUsageCounts(rows: unknown): UsageCounts | null {
  const [counts, setCounts] = useState<UsageCounts | null>(null);
  useEffect(() => {
    let gone = false;
    usageService.get().then(c => { if (!gone) setCounts(c); }).catch(() => {}); // the server still refuses a delete that would orphan rows
    return () => { gone = true; };
  }, [rows]);
  return counts;
}
