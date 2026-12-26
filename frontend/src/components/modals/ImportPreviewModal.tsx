// src/components/ImportPreviewModal.jsx
import { useState, useEffect, useMemo } from 'react';
import { X, Trash2, ChevronLeft, ChevronRight, CheckCircle, Zap, ClipboardList } from 'lucide-react';
import type { Category, ImportItem, ImportPreview } from '@/types';
import FieldError from '../shared/FieldError';
import { CATEGORY_ICON_MAP } from '../../constants/categoryIcons';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface ImportPreviewModalProps {
  importPreview: ImportPreview | null;
  setImportPreview: React.Dispatch<React.SetStateAction<ImportPreview | null>>;
  confirmImport: () => void;
  isProcessing?: boolean;
  categories: Category[];
}

export default function ImportPreviewModal({ importPreview, setImportPreview, confirmImport, isProcessing, categories }: ImportPreviewModalProps) {
  const trapRef = useFocusTrap<HTMLDivElement>();
  const [previewPage, setPreviewPage] = useState(1);
  const PER_PAGE = 30;

  // กลับไปหน้า 1 เมื่อเปิดพรีวิวใหม่เท่านั้น — การแก้/ลบแถวสร้าง importPreview ใหม่ทุกครั้ง ถ้าผูกกับอ็อบเจกต์นี้ ผู้ใช้จะเด้งกลับหน้า 1 ทุกตัวอักษรที่พิมพ์
  const isOpen = Boolean(importPreview);
  useEffect(() => { if (isOpen) setPreviewPage(1); }, [isOpen]);

  // ดักปุ่ม ESC
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && importPreview) setImportPreview(null); };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [importPreview, setImportPreview]);

  const updateItem  = (id: string, field: keyof ImportItem, value: string) => setImportPreview(prev => prev && ({ ...prev, items: prev.items.map(i => i.id === id ? { ...i, [field]: value } : i) }));
  const deleteItem  = (id: string) => setImportPreview(prev => prev && ({ ...prev, items: prev.items.filter(i => i.id !== id) }));

  const allItems = importPreview?.items ?? [];
  const allCats  = importPreview?.updatedCategories || categories;

  // ใช้ useMemo และ Slice แบ่งหน้าแบบตรงไปตรงมา
  const { pageItems, totalPages, page } = useMemo(() => {
    const total = Math.ceil(allItems.length / PER_PAGE) || 1;
    // ป้องกันกรณีลบข้อมูลจนหมดหน้า แล้วเลขหน้าค้าง
    const safePage = Math.min(previewPage, total); 
    const startIndex = (safePage - 1) * PER_PAGE;
    
    return {
      pageItems: allItems.slice(startIndex, startIndex + PER_PAGE),
      totalPages: total,
      page: safePage // what is shown, so the counter and the arrows agree with the rows even after the last page was emptied
    };
  }, [allItems, previewPage]);

  // hook ทุกตัวต้องอยู่เหนือบรรทัดนี้ (modal ถูก mount ตลอดโดย importPreview เป็น null ก่อน ลำดับ hook ต้องคงที่)
  if (!importPreview) return null;

  // A blank or zero amount would be saved as a ฿0 row, and a negative one on an expense is refused by the server (failing the whole file).
  // Only a savings row may be negative: that is a sell.
  const kindOf = (name: string) => allCats.find(c => c.name === name)?.type;
  const isBadAmount = (i: ImportItem) => {
    const n = Number(i.amount);
    return !Number.isFinite(n) || n === 0 || (n < 0 && kindOf(i.category) !== 'savings');
  };
  const badCount = allItems.filter(isBadAmount).length;

  const inputCls = "w-full bg-surface outline-hidden text-xs leading-6 px-2 py-0.5 rounded-none border border-line-strong text-slate-300 focus:border-accent-ink transition-colors";

  return (
    <div className="fixed inset-0 bg-black/75 z-100 flex items-center justify-center backdrop-blur-xs p-4 animate-in fade-in duration-200">
      <div ref={trapRef} role="dialog" aria-modal="true" aria-label="ตรวจสอบข้อมูลก่อนนำเข้า" tabIndex={-1} className="rounded-none shadow-2xl flex flex-col w-full max-w-3xl border border-line-strong bg-canvas"
        style={{ maxHeight: 'calc(100vh - 48px)' }}>

        {/* Header */}
        <div className="px-5 py-4 border-b border-line bg-surface flex justify-between items-center shrink-0">
          <div>
            <h3 className="text-sm font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-accent-ink" /> ตรวจสอบก่อนนำเข้า <span className="text-ink-muted font-normal">/ Data Import Preview</span>
            </h3>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              <span className="text-xs text-slate-300">
                พบ <strong className="text-accent-ink">{allItems.length} รายการ</strong>
              </span>
              {importPreview.isCategoryChanged && (
                <span className="text-[11px] font-bold px-1.5 py-0.5 rounded-pill bg-amber-500/20 text-amber-500 border border-amber-500/30">
                  จะสร้างหมวดหมู่ใหม่
                </span>
              )}
              {importPreview.skippedDuplicates > 0 && (
                <span className="text-[11px] font-bold text-ink-body">ข้าม {importPreview.skippedDuplicates} รายการที่มีอยู่แล้ว</span>
              )}
              {importPreview.skippedInvalid > 0 && (
                <span className="text-[11px] font-bold text-warn">ข้าม {importPreview.skippedInvalid} แถวที่วันที่ไม่ถูกต้อง</span>
              )}
              <span className="text-[11px] text-slate-500 font-mono">แก้ไขได้ก่อนนำเข้า</span>
            </div>
          </div>
          <button onClick={() => setImportPreview(null)} className="p-1.5 text-slate-400 hover:text-white transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Table header */}
        <div className="grid grid-cols-[64px_120px_1fr_80px_36px] gap-2 px-4 py-2.5 text-[11px] font-bold border-b shrink-0 bg-surface-hover border-line text-slate-300 uppercase tracking-wider select-none">
          <span>ประเภท</span><span>หมวดหมู่</span><span>รายละเอียด</span><span className="text-right">จำนวนเงิน</span><span />
        </div>

        {/* Rows */}
        <div className="grow overflow-y-auto min-h-0 scrollbar-tactical bg-surface">
          {pageItems.length === 0 ? (
            <div className="p-8 text-center text-xs font-mono text-slate-500">ไม่มีรายการข้อมูล</div>
          ) : (
            pageItems.map((item, idx) => {
              const catObj = allCats.find(c => c.name === item.category);
              const isInc  = catObj?.type === 'income';
              const isSav  = catObj?.type === 'savings';
              const bad    = isBadAmount(item);
              const isNewDate = idx === 0 || item.date !== pageItems[idx - 1].date;
              
              return (
                <div key={item.id}>
                  {isNewDate && (
                    <div className="px-4 py-1.5 text-[11px] font-bold sticky top-0 z-10 border-b bg-surface-hover text-slate-300 border-line select-none font-mono">
                      {item.date}
                    </div>
                  )}
                  <div className="grid grid-cols-[64px_120px_1fr_80px_36px] gap-2 px-4 py-2 items-center border-b transition-colors border-line/50 hover:bg-surface-hover/50">
                    <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-none text-center truncate ${
                      isInc 
                        ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-900/30' 
                        : isSav
                          ? 'bg-savings/10 text-savings border border-savings/30'
                          : 'bg-expense/5 text-expense border border-expense/15'
                    }`}>
                      {isInc ? 'รายรับ' : isSav ? 'เงินออม' : 'รายจ่าย'}
                    </span>
                    <select 
                      value={item.category} 
                      onChange={e => updateItem(item.id, 'category', e.target.value)}
                      className="text-[11px] font-bold py-1.5 px-1.5 rounded-none border outline-hidden cursor-pointer w-full bg-surface border-line-strong text-slate-300 focus:border-accent-ink transition-colors"
                    >
                      {allCats.map(c => (
                        <option key={c.id} value={c.name}>
                          {c.icon && !CATEGORY_ICON_MAP[c.icon] ? `${c.icon} ` : ''}{c.name}
                        </option>
                      ))}
                    </select>
                    
                    <input 
                      type="text" 
                      value={item.description} 
                      onChange={e => updateItem(item.id, 'description', e.target.value)} 
                      className={inputCls} 
                    />
                    
                    <input 
                      type="number" 
                      step="any" 
                      value={item.amount} 
                      onChange={e => updateItem(item.id, 'amount', e.target.value)} 
                      aria-label="จำนวนเงิน"
                      aria-invalid={bad}
                      aria-describedby={bad ? 'import-amount-err' : undefined}
                      className={`${inputCls} text-right font-bold ${bad ? 'tint-danger' : ''}`} 
                    />
                    
                    <button 
                      onClick={() => deleteItem(item.id)} 
                      className="p-1.5 rounded-none text-slate-500 hover:text-danger hover:bg-danger/10 transition-all flex items-center justify-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-line bg-surface flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 select-none">
            <button 
              onClick={() => setPreviewPage(Math.max(1, page - 1))} 
              disabled={page === 1}
              className="p-1.5 rounded-none border border-line-strong disabled:opacity-30 bg-surface text-slate-300 hover:bg-surface-hover transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-slate-400">หน้า {page}/{totalPages} ({allItems.length} รายการ)</span>
            <button 
              onClick={() => setPreviewPage(Math.min(totalPages, page + 1))} 
              disabled={page === totalPages}
              className="p-1.5 rounded-none border border-line-strong disabled:opacity-30 bg-surface text-slate-300 hover:bg-surface-hover transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <FieldError id="import-amount-err" message={badCount > 0 ? `แก้จำนวนเงิน ${badCount} รายการที่ว่าง เป็น 0 หรือติดลบ (ติดลบได้เฉพาะการขายในหมวดลงทุน/ออม) ก่อนนำเข้า` : null} />
          <div className="flex gap-2 w-full sm:w-auto">
            <button 
              onClick={() => setImportPreview(null)}
              className="flex-1 sm:flex-none px-5 py-2.5 rounded-none font-bold text-xs border border-line-strong text-slate-300 hover:bg-surface-hover transition-colors"
            >
              ยกเลิก
            </button>
            <button 
              onClick={confirmImport} 
              disabled={isProcessing || allItems.length === 0 || badCount > 0}
              className="flex-1 sm:flex-none px-6 py-2.5 rounded-none font-bold text-xs text-on-accent bg-accent hover:bg-accent-active border border-accent-ink transition-colors disabled:opacity-30 flex items-center justify-center gap-2"
            >
              {isProcessing ? <Zap className="w-3.5 h-3.5 animate-pulse" /> : <CheckCircle className="w-3.5 h-3.5" />}
              {isProcessing ? 'กำลังนำเข้า...' : `Import ${allItems.length} รายการ`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}