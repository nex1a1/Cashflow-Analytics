// Small building blocks shared by the hand-drawn SVG charts (budget burn-up, allocation trend).
import { type SVGProps, useEffect, useRef, useState } from 'react';
import { FONT_MONO, tc } from '@/constants/theme';

/** Tracks the container's pixel size so the SVG viewBox can match it 1:1 (keeps text and strokes unscaled). */
export function useSvgSize(initW = 800, initH = 0) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: initW, h: initH });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      setSize(s => {
        const next = { w: w > 0 ? w : s.w, h: h > 0 ? h : s.h };
        return next.w === s.w && next.h === s.h ? s : next;
      });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** "M x y L x y …" through the points. */
export const linePath = (pts: readonly (readonly [number, number])[]) =>
  pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x} ${y}`).join(' ');

/** Chart text: the 11px mono floor, everything else passed through. */
export const MonoText = (props: SVGProps<SVGTextElement>) => <text fontSize="11" fontFamily={FONT_MONO} {...props} />;
