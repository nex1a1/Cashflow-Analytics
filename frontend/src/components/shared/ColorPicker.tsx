import { useState, useEffect, useRef } from 'react';
import { useAnchoredPopover } from '@/hooks/useAnchoredPopover';
import { createPortal } from 'react-dom';
import { Pipette } from 'lucide-react';

// Helper to convert HSL values to standard HEX format
function hslToHex(h: number, s: number, l: number): string {
  l /= 100;
  const a = (s * Math.min(l, 1 - l)) / 100;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

const COLS = 15;
const ROWS = 10;
const COLOR_PALETTE: string[] = [];

// Generate the multi-dimensional color palette
for (let r = 0; r < ROWS; r++) {
  let s = 70;
  let l = 50;
  
  if (r === 0) { s = 45; l = 85; }
  else if (r === 1) { s = 65; l = 78; }
  else if (r === 2) { s = 80; l = 70; }
  else if (r === 3) { s = 90; l = 60; }
  else if (r === 4) { s = 95; }
  else if (r === 5) { s = 85; l = 42; }
  else if (r === 6) { s = 75; l = 34; }
  else if (r === 7) { s = 65; l = 25; }
  else if (r === 8) { s = 55; l = 16; }
  
  for (let c = 0; c < COLS; c++) {
    if (r === ROWS - 1) {
      const grayL = Math.round(92 - (c / (COLS - 1)) * 80);
      COLOR_PALETTE.push(hslToHex(220, 10, grayL));
    } else if (c === COLS - 1) {
      COLOR_PALETTE.push(hslToHex(220, 12, l));
    } else {
      const h = Math.round((c / (COLS - 1)) * 360);
      COLOR_PALETTE.push(hslToHex(h, s, l));
    }
  }
}

const CURATED_PALETTES = [
  {
    name: 'โทนอุ่น',
    colors: [
      '#DA291C', '#FF4D4D', '#FF7675', '#FF9F43', '#F0932B', '#E17055',
      '#D63031', '#AE0E0E', '#FD79A8', '#E84393', '#F39C12', '#F1C40F'
    ]
  },
  {
    name: 'โทนเย็น',
    colors: [
      '#10B981', '#2ECC71', '#27AE60', '#1ABC9C', '#16A085', '#7BED9F',
      '#3B82F6', '#3498DB', '#0984E3', '#74B9FF', '#00CEC9', '#54A0FF'
    ]
  },
  {
    name: 'ม่วงและเทา',
    colors: [
      '#8B5CF6', '#9B59B6', '#8E44AD', '#A29BFE', '#E056FD', '#6C5CE7',
      '#94A3B8', '#64748B', '#475569', '#334155', '#1E293B', '#0F172A'
    ]
  }
];

export interface ColorPickerProps {
  color: string;
  onChange: (color: string) => void;
  /** whose colour it is, for screen readers */
  label?: string;
}

export default function ColorPicker({ color, onChange, label }: ColorPickerProps) {
  const [tab, setTab] = useState<'spectrum' | 'curated'>('spectrum');
  const [hexInput, setHexInput] = useState<string>(color);
  // colour under the pointer in the browser's own picker, not chosen yet
  const [draft, setDraft] = useState<string | null>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  
  // 290 × 290 popover under the button, flipped left / up when it would leave the window
  const { open, setOpen, pos, btnRef, popRef: paletteRef, toggle: handleOpen } = useAnchoredPopover((rect) => {
    const W = 290, H = 290;
    let left = rect.left;
    if (left + W > window.innerWidth - 8) left = rect.right - W;
    let top = rect.bottom + 4;
    if (top + H > window.innerHeight - 8) top = rect.top - H - 4;
    return { top, left };
  });

  useEffect(() => {
    setHexInput(color);
    setDraft(null);
  }, [color]);

  // React's onChange on a colour input fires on every move of the pointer (it listens to `input`), and each one would be
  // a save. The DOM `change` event comes once, when the browser's picker is closed.
  useEffect(() => {
    const el = nativeRef.current;
    if (!open || !el) return;
    const pick = () => onChange(el.value);
    el.addEventListener('change', pick);
    return () => el.removeEventListener('change', pick);
  }, [open, onChange]);

  const swatch = (c: string) => (
    <button
      key={c}
      type="button"
      onClick={() => { onChange(c); setOpen(false); }}
      className={`aspect-square w-full rounded-none cursor-pointer relative hover:z-10 hover:ring-1 hover:ring-white transition-transform hover:scale-105 ${
        color?.toLowerCase() === c.toLowerCase() ? 'ring-1 ring-white z-10 scale-105' : ''
      }`}
      style={{ backgroundColor: c }}
      title={c}
      aria-label={`สี ${c}`}
    />
  );

  const handleHexInputChange = (val: string) => {
    setHexInput(val);
    // six digits are complete as soon as they are typed; three could still be the start of six ("#ff0" -> "#ff0000"), so those wait for blur / Enter
    if (/^#?[0-9A-F]{6}$/i.test(val.trim())) onChange(val.trim().startsWith('#') ? val.trim() : `#${val.trim()}`);
  };

  // Always stored as six digits: other screens append two more for transparency ("#RRGGBB35"), which breaks on "#f00"
  const commitShortHex = () => {
    const m = /^#?([0-9A-F]{3})$/i.exec(hexInput.trim());
    if (m) onChange(`#${m[1].replace(/./g, '$&$&')}`);
  };

  return (
    <div className="relative shrink-0 flex items-center select-none">
      <button 
        ref={btnRef} 
        onClick={handleOpen} 
        type="button"
        className="w-5 h-5 border rounded-sm border-line-strong cursor-pointer hover:border-accent/50 transition-colors shadow-xs"
        style={{ backgroundColor: color }}
        title="เลือกสี"
        aria-label={label ? `เลือกสีของ ${label}` : 'เลือกสี'}
      />
      
      {open && createPortal(
        <div 
          ref={paletteRef}
          className="fixed z-9999 shadow-[0_24px_50px_rgb(0_0_0/calc(0.92*var(--shadow-k))),0_0_1px_1px_rgb(var(--overlay)/0.05)] border bg-canvas border-neutral-800/90 rounded-md w-[290px] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100"
          style={{ top: pos.top, left: pos.left }}
        >
          {/* Laser Hairline Accent */}
          <div className="h-[2px] w-full bg-linear-to-r from-transparent via-accent to-transparent shrink-0 opacity-80" />

          <div className="p-3 flex flex-col gap-2">
            {/* Tabs Header */}
            <div className="flex border-b border-line pb-1 mb-1">
              <button
                type="button"
                onClick={() => setTab('spectrum')}
                className={`flex-1 pb-1 text-[11px] font-black tracking-wider uppercase border-b-2 transition-all cursor-pointer ${
                  tab === 'spectrum' 
                    ? 'border-accent-ink text-ink-display' 
                    : 'border-transparent text-ink-muted hover:text-ink-body'
                }`}
              >
                ทุกสี
              </button>
              <button
                type="button"
                onClick={() => setTab('curated')}
                className={`flex-1 pb-1 text-[11px] font-black tracking-wider uppercase border-b-2 transition-all cursor-pointer ${
                  tab === 'curated' 
                    ? 'border-accent-ink text-ink-display' 
                    : 'border-transparent text-ink-muted hover:text-ink-body'
                }`}
              >
                สีแนะนำ
              </button>
            </div>

            {/* Tab Content: Spectrum Grid */}
            {tab === 'spectrum' && (
              <div 
                className="grid gap-px bg-line-strong p-px rounded-sm border border-line/50"
                style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}
              >
                {COLOR_PALETTE.map(swatch)}
              </div>
            )}

            {/* Tab Content: Curated Palettes */}
            {tab === 'curated' && (
              <div className="flex flex-col gap-2.5 py-1">
                {CURATED_PALETTES.map(grp => (
                  <div key={grp.name} className="flex flex-col">
                    <span className="text-[11px] font-black tracking-widest text-ink-muted uppercase mb-1">
                      {grp.name}
                    </span>
                    <div className="grid grid-cols-12 gap-[2px]">
                      {grp.colors.map(swatch)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Color Preview & Custom Input Footer */}
            <div className="flex items-center gap-2 pt-2 border-t border-line mt-1">
              <div 
                className="w-8 h-8 rounded-sm border border-line-strong shrink-0 shadow-inner" 
                style={{ backgroundColor: draft ?? color }}
                title="สีปัจจุบัน"
              />
              
              <div className="relative w-8 h-8 rounded-sm border border-line-strong bg-surface flex items-center justify-center hover:bg-surface-elevated hover:border-accent-ink shrink-0 cursor-pointer transition-colors">
                <Pipette className="w-4 h-4 text-ink-body pointer-events-none" />
                <input 
                  type="color" 
                  ref={nativeRef}
                  value={draft ?? color}
                  onChange={e => { setDraft(e.target.value); setHexInput(e.target.value); }}
                  className="absolute inset-0 opacity-0 w-full h-full cursor-pointer" 
                  title="สีกำหนดเอง" aria-label="สีกำหนดเอง" 
                />
              </div>

              <div className="flex-1 flex items-center gap-1.5 bg-surface border border-line-strong px-2 py-1 h-8 rounded-sm focus-within:border-neutral-400 transition-colors">
                <span className="text-[11px] font-mono text-ink-muted font-black select-none">HEX</span>
                <input
                  type="text"
                  value={hexInput}
                  onChange={e => handleHexInputChange(e.target.value)}
                  onBlur={commitShortHex}
                  onKeyDown={e => { if (e.key === 'Enter') commitShortHex(); }}
                  maxLength={7}
                  className="w-full bg-transparent text-xs font-mono font-bold text-ink-body outline-hidden text-right uppercase"
                  placeholder="#000000"
                  aria-label="รหัสสี HEX"
                />
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
