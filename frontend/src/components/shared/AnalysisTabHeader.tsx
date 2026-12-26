import React, { useId, useRef } from 'react';
import { DisabledHint } from './panelParts';

export interface AnalysisTabItem<T extends string> {
  id: T;
  label: string;
  disabled?: boolean;
  title?: string;
}

/** แถบสลับโหมดแบบเดียวกับ SummaryCards — ใช้ซ้ำได้กับ id อื่น (เช่นหน้าพอร์ต) */
export const AnalysisTabHeader = <T extends string>({
  activeTab,
  tabs,
  onChange,
  aside,
  label = 'สลับมุมมอง',
  idBase
}: {
  activeTab: T;
  tabs: readonly AnalysisTabItem<T>[];
  onChange: (id: T) => void;
  aside?: React.ReactNode;
  label?: string;
  /** ส่งมาเมื่อผู้เรียกมี tabpanel เอง: panel ใช้ `${idBase}-panel-${id}` และ aria-labelledby `${idBase}-tab-${id}` */
  idBase?: string;
}) => {
  const uid = useId();
  const base = idBase ?? uid;
  const listRef = useRef<HTMLDivElement>(null);

  // Roving tabindex: Tab เข้าแท็บที่เลือกอยู่ แล้วใช้ ← → Home End เลื่อนโฟกัส (รวมแท็บที่ใช้ไม่ได้ เพื่ออ่านเหตุผลได้) Enter/Space เพื่อเลือก
  const tabStopId = tabs.some(t => t.id === activeTab && !t.disabled)
    ? activeTab
    : (tabs.find(t => !t.disabled) ?? tabs[0])?.id;

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const els = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? []);
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : (i + dir + els.length) % els.length;
    els[next].focus();
  };

  return (
    <div className="flex items-center justify-between px-2 border-b border-line bg-surface/80">
      <div ref={listRef} role="tablist" aria-label={label} onKeyDown={onKeyDown} className="flex items-center gap-0.5">
        <div className="w-[3px] h-3 bg-accent shrink-0 mr-1.5" aria-hidden="true" />
        {tabs.map(tab => {
          const isDisabled = Boolean(tab.disabled);
          const isActive = activeTab === tab.id && !isDisabled;
          const reasonId = isDisabled && tab.title ? `${base}-reason-${tab.id}` : undefined;
          return (
            <div key={tab.id} className="relative group/hint flex items-center">
              <button
                type="button"
                role="tab"
                id={`${base}-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={idBase && !isDisabled ? `${idBase}-panel-${tab.id}` : undefined}
                aria-disabled={isDisabled}
                aria-describedby={reasonId}
                tabIndex={tab.id === tabStopId ? 0 : -1}
                onClick={() => !isDisabled && onChange(tab.id)}
                className={`px-3 py-1.5 text-[11px] font-semibold border-b-2 -mb-px transition-none focus:outline-hidden focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-white ${
                  isDisabled
                    ? 'cursor-not-allowed text-ink-muted border-b-transparent'
                    : isActive
                    ? 'text-neutral-100 border-b-accent-ink'
                    : 'text-ink-body border-b-transparent hover:text-ink-display'
                }`}
              >
                {tab.label}
              </button>
              {reasonId && <DisabledHint id={reasonId} text={tab.title!} align="left" />}
            </div>
          );
        })}
      </div>
      {aside}
    </div>
  );
};
