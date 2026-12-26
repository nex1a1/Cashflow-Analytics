import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Dropdown from '@/components/shared/Dropdown';
import FieldError from '@/components/shared/FieldError';
import { usePortfolio } from '@/context/PortfolioContext';
import { formatBaht } from '@/utils/formatters';
import { PortfolioAsset } from '@/types';
import {
  isGoldKind, toBaseUnits, fromBaseUnits, pricePerDisplayUnit, trimNum, formatUnits, checkPriceSanity, GRAMS_PER_BAHT_GOLD,
} from '@/views/Portfolio/portfolioHelpers';

export type TradeSide = 'buy' | 'sell';

export interface InvestFieldsProps {
  assetId: string;
  side: TradeSide;
  units: string;
  /** จำนวนเงินที่กรอกอยู่ (บวกเสมอ) ใช้คำนวณราคาต่อหน่วย/จำนวนหน่วย */
  amount?: number;
  onAssetChange: (assetId: string) => void;
  onSideChange: (side: TradeSide) => void;
  onUnitsChange: (units: string) => void;
  onEnter?: () => void;
  unitsError?: string;
  idPrefix: string;
  /** จำนวนที่ขายได้จริงของสินทรัพย์นี้ เมื่อฟอร์มมีรายการที่ยังไม่นับ (ตะกร้า) หรือกำลังแก้แถวเดิม; ไม่ส่ง = asset.units */
  heldUnits?: (asset: PortfolioAsset) => number;
}

const NONE = '';
const FIELD = 'flex-1 min-w-0 px-2 py-1.5 text-xs border bg-canvas border-line-strong text-ink-display text-right font-bold tabular-nums outline-hidden focus:border-accent-ink';
const LABEL = 'text-[11px] font-bold text-ink-muted shrink-0 w-[104px]';
/** ต่างจากที่ถือไม่เกินนี้ (สัดส่วน) = เศษจากการปัด/แปลงกรัม ถือว่าขายทั้งหมด ไม่ให้เหลือเศษค้างหรือขายเกิน */
const SELL_ALL_TOLERANCE = 1e-5;
const cleanNum = (v: string) => v.replace(/[^\d.]/g, '');

interface UnitsEditorProps extends Pick<InvestFieldsProps, 'side' | 'units' | 'amount' | 'onUnitsChange' | 'onEnter' | 'unitsError' | 'idPrefix'> {
  asset: PortfolioAsset;
  held: number;
}

/**
 * กรอกได้ 2 ทาง: (1) จำนวนหน่วยที่ได้มา → โชว์ราคาต่อหน่วยให้  (2) ราคาต่อหน่วย + จำนวนเงิน → คำนวณหน่วยให้
 * ทองกรอกเป็นกรัมได้ (ระบบเก็บเป็นบาททอง แปลงให้) ค่าที่ส่งออกไปฟอร์มเป็นหน่วยของระบบเสมอ
 */
const UnitsEditor = memo(function UnitsEditor({ asset, held, side, units, amount, onUnitsChange, onEnter, unitsError, idPrefix }: UnitsEditorProps) {
  const gold = isGoldKind(asset.kind);
  const [gram, setGram] = useState(gold);
  const [byPrice, setByPrice] = useState(false);
  const [rawUnits, setRawUnits] = useState(() => (units ? trimNum(fromBaseUnits(Number(units), gold), 8) : ''));
  const [rawPrice, setRawPrice] = useState('');
  const lastEmit = useRef(units);

  const baseName = asset.unitLabel || 'หน่วย';
  const unitName = gram ? 'กรัม' : baseName;

  const emit = useCallback((base: number) => {
    const all = side === 'sell' && held > 0 && Math.abs(base - held) <= held * SELL_ALL_TOLERANCE;
    const s = all ? trimNum(held, 10) : trimNum(base, 8);
    lastEmit.current = s;
    onUnitsChange(s);
  }, [onUnitsChange, side, held]);

  // ฟอร์มถูกรีเซ็ต/โหลดรายการเดิมจากข้างนอก → ตามค่าใหม่
  useEffect(() => {
    if (units === lastEmit.current) return;
    lastEmit.current = units;
    setRawUnits(units ? trimNum(fromBaseUnits(Number(units), gram), 8) : '');
    setRawPrice('');
    setByPrice(false);
  }, [units, gram]);

  // โหมดกรอกราคา: จำนวนเงินหรือราคาเปลี่ยน → คำนวณหน่วย
  useEffect(() => {
    if (!byPrice) return;
    const p = Number(rawPrice);
    const n = amount && amount > 0 && p > 0 ? amount / p : 0;
    setRawUnits(trimNum(n, 8));
    emit(toBaseUnits(n, gram));
  }, [byPrice, rawPrice, amount, gram, emit]);

  const displayUnits = Number(rawUnits);
  const perUnit = amount && amount > 0 && displayUnits > 0 ? amount / displayUnits : null;
  const market = asset.price != null ? pricePerDisplayUnit(asset.price, gram) : null;
  const diffPct = perUnit && market ? (perUnit / market - 1) * 100 : null;
  const farOff = perUnit != null && checkPriceSanity(perUnit, market) === 'far';

  const onUnitsInput = (v: string) => {
    const c = cleanNum(v);
    setRawUnits(c);
    setByPrice(false);
    setRawPrice('');
    emit(toBaseUnits(Number(c), gram));
  };

  const sellAll = () => {
    setRawUnits(trimNum(fromBaseUnits(held, gram), 8));
    setByPrice(false);
    setRawPrice('');
    emit(held);
  };
  // เตือนเฉยๆ ไม่ห้ามบันทึก: อาจกำลังลงรายการย้อนหลังโดยยังไม่ได้ลงรายการซื้อ
  const overHeld = side === 'sell' && Number(units) - held > 1e-9;

  const switchUnit = (toGram: boolean) => {
    if (toGram === gram) return;
    const k = toGram ? GRAMS_PER_BAHT_GOLD : 1 / GRAMS_PER_BAHT_GOLD;
    setGram(toGram);
    if (byPrice) setRawPrice(trimNum(Number(rawPrice) / k, 4)); // ราคา/กรัม ↔ ราคา/บาททอง; หน่วยคำนวณใหม่ให้เอง
    else setRawUnits(trimNum(displayUnits * k, 8));
  };

  const priceShown = byPrice ? rawPrice : (perUnit ? trimNum(perUnit, 2) : '');
  const enter = (e: React.KeyboardEvent) => { if (e.key === 'Enter' && onEnter) { e.preventDefault(); onEnter(); } };

  return (
    <div className="flex flex-col gap-2">
      <div>
        <div className="flex items-center gap-2">
          <label htmlFor={`${idPrefix}-units`} className={LABEL}>
            จำนวน{unitName}ที่{side === 'buy' ? 'ได้มา' : 'ขายไป'}
          </label>
          <input
            id={`${idPrefix}-units`}
            type="text"
            inputMode="decimal"
            value={rawUnits}
            onChange={e => onUnitsInput(e.target.value)}
            onKeyDown={enter}
            aria-invalid={!!unitsError}
            aria-describedby={unitsError ? `${idPrefix}-units-err` : undefined}
            placeholder={gram ? 'เช่น 0.2393' : 'เช่น 0.0234'}
            className={FIELD}
          />
          {gold && (
            <div role="group" aria-label="หน่วยของทอง" className="flex p-0.5 border shrink-0 bg-canvas border-line">
              {([[true, 'กรัม'], [false, baseName]] as const).map(([g, label]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={gram === g}
                  onClick={() => switchUnit(g)}
                  className={`px-2 py-1 text-[11px] font-black ${gram === g ? 'bg-surface-elevated text-ink-display' : 'text-ink-muted hover:text-ink-display'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <FieldError id={`${idPrefix}-units-err`} message={unitsError} />
      </div>

      {side === 'sell' && (
        <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
          <span role="status" className={overHeld ? 'text-warn font-semibold' : 'text-ink-muted'}>
            {overHeld && 'ขายมากกว่าที่ถือ — '}ถืออยู่ {formatUnits(fromBaseUnits(held, gram))} {unitName}
          </span>
          {held > 0 && (
            <button type="button" onClick={sellAll} className="px-2 py-1 font-bold border shrink-0 border-line text-ink-soft hover:text-ink-display hover:bg-surface-elevated">
              ขายทั้งหมด
            </button>
          )}
        </div>
      )}

      <div className="flex items-center gap-2">
        <label htmlFor={`${idPrefix}-price`} className={LABEL}>ราคาต่อ{unitName} (฿)</label>
        <input
          id={`${idPrefix}-price`}
          type="text"
          inputMode="decimal"
          value={priceShown}
          onChange={e => { setRawPrice(cleanNum(e.target.value)); setByPrice(true); }}
          onKeyDown={enter}
          placeholder={`กรอกราคา → คำนวณจำนวน${unitName}ให้`}
          className={FIELD}
        />
      </div>

      {gold && gram && displayUnits > 0 && (
        <p className="text-[11px] text-ink-muted tabular-nums">
          = {trimNum(toBaseUnits(displayUnits, true), 6)} {baseName} (1 {baseName} = {GRAMS_PER_BAHT_GOLD} กรัม)
        </p>
      )}
      {byPrice && !(amount && amount > 0) && (
        <p className="text-[11px] text-warn">กรอกจำนวนเงินด้วย ระบบจะคำนวณจำนวน{unitName}จากราคาที่กรอก</p>
      )}
      {market != null && perUnit != null && diffPct != null && (
        <p className={`text-[11px] tabular-nums ${farOff ? 'text-warn font-semibold' : 'text-ink-muted'}`}>
          ตลาดล่าสุด {formatBaht(market)} ต่อ{unitName} · ที่กรอก{diffPct >= 0 ? 'สูงกว่า' : 'ต่ำกว่า'} {Math.abs(diffPct).toFixed(1)}%
          {farOff && ' — ห่างจากตลาดมาก ตรวจหน่วยและจำนวนเงินอีกครั้ง'}
        </p>
      )}
    </div>
  );
});

const InvestFields = memo(function InvestFields({
  assetId, side, units, amount, onAssetChange, onSideChange, onUnitsChange, onEnter, unitsError, idPrefix, heldUnits,
}: InvestFieldsProps) {
  const { portfolio } = usePortfolio();
  const assets = portfolio?.assets ?? [];
  const options = useMemo(
    () => [{ value: NONE, label: 'ออมทั่วไป (ไม่ผูกสินทรัพย์)' }, ...assets.map(a => ({ value: a.id, label: a.name }))],
    [assets],
  );
  const asset = assets.find(a => a.id === assetId);

  return (
    <div className="flex flex-col gap-2 p-2.5 border border-line bg-canvas/60">
      <div className="flex gap-2 items-center">
        <div className="flex-1 min-w-0">
          <Dropdown
            value={assetId}
            options={options}
            onChange={onAssetChange}
            className="w-full bg-canvas border-line text-ink-display"
            aria-label="สินทรัพย์"
          />
        </div>
        <div role="group" aria-label="ซื้อหรือขาย" className="flex p-0.5 border shrink-0 bg-canvas border-line">
          {([['buy', 'ซื้อ'], ['sell', 'ขาย']] as const).map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={side === val}
              onClick={() => onSideChange(val)}
              className={`px-3 py-1 text-[11px] font-black transition-colors ${
                side === val ? `bg-surface-elevated ${val === 'sell' ? 'text-info' : 'text-savings'}` : 'text-ink-muted hover:text-ink-display'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {asset && (
        <UnitsEditor
          key={asset.id}
          asset={asset}
          held={Math.max(0, heldUnits ? heldUnits(asset) : asset.units)}
          side={side}
          units={units}
          amount={amount}
          onUnitsChange={onUnitsChange}
          onEnter={onEnter}
          unitsError={unitsError}
          idPrefix={idPrefix}
        />
      )}
      {side === 'sell' && (
        <p className="text-[11px] text-ink-muted">ขาย = เงินกลับเข้ามา หักออกจากยอดออมสุทธิ ส่วนต่างจากต้นทุนคือกำไร/ขาดทุนในหน้าพอร์ต</p>
      )}
    </div>
  );
});

export default InvestFields;
