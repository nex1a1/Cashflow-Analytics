import React from 'react';
import { DAY_OF_WEEK_LABELS } from '../utils/calendarPeriodHelpers';

// โครงเดียวกับหน้าจริง (ซ้าย: หัว → ตาราง → สรุป · ขวา: รายการหมวดหมู่) เพื่อให้ตอนข้อมูลมาไม่มีอะไรกระโดด
export default function CalendarSkeleton(): React.ReactElement {
  const block = 'bg-surface-elevated rounded-none animate-pulse';

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_290px] items-start gap-3.5 w-full">
      <div className="flex flex-col space-y-3.5 min-w-0">
        {/* Header skeleton */}
        <div className="bg-surface rounded-none border border-line p-4">
          <div className="flex items-center gap-4">
            <div className={`h-7 w-56 ${block}`} />
          </div>
        </div>

        {/* Grid skeleton */}
        <div className="rounded-none border border-line overflow-hidden flex flex-col">
          <div className="grid grid-cols-7 gap-px bg-line border-b border-line">
            {DAY_OF_WEEK_LABELS.map(label => (
              <div key={label} className="py-2 flex justify-center bg-surface">
                <div className={`h-[18px] w-6 ${block}`} />
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px bg-line">
            {Array.from({ length: 35 }).map((_, i) => (
              <div key={i} className="min-h-[166px] flex flex-col bg-canvas">
                <div className="flex items-center justify-between px-2 py-1.5 border-b border-line/30">
                  <div className={`h-5 w-5 ${block}`} />
                  <div className={`h-[23px] w-16 ${block}`} />
                </div>
                <div className="flex flex-col gap-1.5 p-2 grow">
                  {i % 3 === 0 && <div className={`h-3 w-14 ${block}`} />}
                  {i % 4 === 0 && <div className={`h-3 w-16 ${block}`} />}
                  {i % 5 === 0 && <div className={`h-3 w-12 ${block}`} />}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer skeleton */}
        <div className="bg-surface rounded-none border border-line p-3 px-4 flex gap-2.5 items-center">
          <div className={`h-4 w-10 ${block}`} />
          <div className={`h-5 w-20 ${block}`} />
          <div className={`h-5 w-20 ${block}`} />
          <div className={`ml-auto h-5 w-14 ${block}`} />
        </div>
      </div>

      {/* Right column: legend (รายรับ / NEED / WANT / SAVE, name ··· amount rows), then the period summary */}
      <div className="flex flex-col gap-3.5 min-w-0">
      <div className="bg-surface rounded-none border border-line">
        <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line">
          <div className={`h-4 w-16 ${block}`} />
          <div className={`h-3 w-28 ${block}`} />
          <div className={`ml-auto h-6 w-14 ${block}`} />
        </div>
        <div className="flex flex-col divide-y divide-line">
          {[2, 6, 5, 2].map((rows, sec) => (
            <div key={sec} className="px-4 py-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <div className={`h-4 w-16 ${block}`} />
                <div className={`h-4 w-28 ${block}`} />
              </div>
              {/* income has no share bar */}
              {sec > 0 && <div className={`h-1 w-full ${block}`} />}
              {Array.from({ length: rows }).map((_, r) => (
                <div key={r} className="flex items-center justify-between py-[3px]">
                  <div className={`h-3 ${r % 2 ? 'w-20' : 'w-28'} ${block}`} />
                  <div className={`h-3 w-14 ${block}`} />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="bg-surface rounded-none border border-line divide-y divide-line">
        {[2, 4].map((rows, sec) => (
          <div key={sec} className="px-4 py-2.5 flex flex-col gap-1.5">
            {Array.from({ length: rows }).map((_, r) => (
              <div key={r} className="flex items-center justify-between py-[3px]">
                <div className={`h-3 ${r % 2 ? 'w-16' : 'w-24'} ${block}`} />
                <div className={`h-3 w-14 ${block}`} />
              </div>
            ))}
          </div>
        ))}
      </div>
      </div>
    </div>
  );
}
