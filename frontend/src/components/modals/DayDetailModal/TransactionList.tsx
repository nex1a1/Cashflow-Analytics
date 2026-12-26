import React, { memo } from 'react';
import { Wallet, Coins, Inbox, PiggyBank } from 'lucide-react';
import ConfirmDeleteButton from '../../shared/ConfirmDeleteButton';
import { formatMoney, formatBaht } from '../../../utils/formatters';
import CategoryGlyph from '../../shared/CategoryGlyph';
import { usePortfolio } from '@/context/PortfolioContext';
import { useFlipList } from '@/hooks/useFlipList';
import { tc } from '@/constants/theme';
import { TransactionDisplay } from '@/types';
import { DayCategory, rowCategory, rowType } from './dayRows';

type RowType = 'income' | 'savings' | 'expense';

const SECTIONS: { type: RowType; label: string; Icon: typeof Wallet; tone: string }[] = [
  { type: 'income', label: 'รายรับ', Icon: Coins, tone: 'text-income' },
  { type: 'savings', label: 'ลงทุน/ออม', Icon: PiggyBank, tone: 'text-savings' },
  { type: 'expense', label: 'รายจ่าย', Icon: Wallet, tone: 'text-expense' },
];

interface TxRowProps {
  tx: TransactionDisplay;
  type: RowType;
  catObj?: DayCategory;
  assetName?: string;
  isEditing: boolean;
  onEdit: (tx: TransactionDisplay) => void;
  onDeleteClick: (id: string) => unknown;
}

export interface TransactionListProps {
  dayTx: TransactionDisplay[];
  catMap: Record<string, DayCategory>;
  handleDelete: (id: string) => unknown;
  onEdit: (tx: TransactionDisplay) => void;
  editingId?: string;
  sortBy?: 'category' | 'amount';
}

/** One line per item: name, category, NEED/WANT, amount. The amount's colour says which way the money went. */
const TxRow = memo(({ tx, type, catObj, assetName, isEditing, onEdit, onDeleteClick }: TxRowProps) => {
  const rowRef = React.useRef<HTMLDivElement>(null);
  // Fade the row out, then delete it (the list then slides the rows below up). The fade holds until the delete
  // settles; if the row is still here shortly after (delete failed), it comes back. No animation API = delete now.
  const fadeOutAndDelete = () => {
    const fade = rowRef.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 150, easing: 'ease-in', fill: 'forwards' });
    if (!fade) { onDeleteClick(tx.id); return; }
    fade.finished.catch(() => {})
      .then(() => onDeleteClick(tx.id))
      .finally(() => setTimeout(() => { if (rowRef.current) fade.cancel(); }, 100));
  };
  const isInc = type === 'income';
  const isSav = type === 'savings';
  const isSell = isSav && Number(tx.amount) < 0;
  const absAmount = Math.abs(Number(tx.amount) || 0);
  const color = catObj?.color || tc('ink-body');
  const name = tx.description || tx.category || 'ไม่มีชื่อ';
  const catName = catObj?.name || tx.category || 'ไม่มีหมวด';
  const groupName = catObj?._group?.name;
  const trade = isSav ? `${isSell ? 'ขาย' : 'ซื้อ'}${assetName ? ` · ${assetName}` : ''}${tx.units ? ` · ${tx.units}` : ''}` : null;

  return (
    <div
      ref={rowRef}
      data-flip-id={tx.id}
      className={`flex items-stretch border-b border-line ${isEditing ? 'bg-accent/15' : 'hover:bg-surface-elevated'}`}
    >
      <button
        type="button"
        onClick={() => onEdit(tx)}
        aria-pressed={isEditing}
        aria-label={`แก้ไขรายการ: ${name} ${formatBaht(absAmount)}`}
        title={`${name}\n${groupName ? `${groupName} › ` : ''}${catName}\nคลิกเพื่อแก้ไข`}
        className="flex-1 min-w-0 flex items-center gap-2.5 pl-2 pr-1 py-1 text-left cursor-pointer"
      >
        <span aria-hidden className="w-1 h-4 shrink-0" style={{ backgroundColor: color }} />
        <CategoryGlyph icon={catObj?.icon} color={color} size={16} className="shrink-0" />
        <span className="flex-1 min-w-0 truncate text-xs leading-6 font-bold text-ink-display">{name}</span>
        {trade ? (
          <span className={`shrink-0 max-w-[240px] truncate text-[11px] leading-6 font-bold ${isSell ? 'text-info' : 'text-savings'}`}>{trade}</span>
        ) : (
          <span className="shrink-0 w-[130px] truncate text-[11px] leading-6 text-ink-muted">{catName}</span>
        )}
        {/* income keeps the empty slot, so the category column lines up across sections */}
        {!isSav && (
          <span className={`shrink-0 w-10 text-[11px] font-bold ${tx.allocation_type === 'want' ? 'text-amber-400' : 'text-rose-400'}`}>
            {isInc ? null : tx.allocation_type?.toUpperCase()}
          </span>
        )}
        <span className={`shrink-0 min-w-[84px] text-right text-xs font-bold tabular-nums tracking-tight ${isInc ? 'text-income' : isSell ? 'text-info' : isSav ? 'text-savings' : 'text-expense'}`}>
          {isSell ? '−฿' : isSav ? '฿' : isInc ? '+฿' : '−฿'}{formatMoney(absAmount)}
        </span>
      </button>
      <div className="shrink-0 flex items-center pr-1">
        <ConfirmDeleteButton
          onConfirm={fadeOutAndDelete}
          tooltip="ลบรายการ"
          itemLabel={`${name} ${isInc ? '+' : isSav ? '' : '−'}${formatBaht(absAmount)}`}
        />
      </div>
    </div>
  );
});
TxRow.displayName = 'TxRow';

export default function TransactionList({ dayTx, catMap, handleDelete, onEdit, editingId, sortBy = 'category' }: TransactionListProps) {
  const sortedTx = sortBy === 'amount'
    ? [...dayTx].sort((a, b) => (Number.parseFloat(String(b.amount)) || 0) - (Number.parseFloat(String(a.amount)) || 0))
    : dayTx;

  const { portfolio } = usePortfolio();
  const assetNames = React.useMemo(
    () => Object.fromEntries((portfolio?.assets ?? []).map(a => [a.id, a.name])) as Record<string, string>,
    [portfolio],
  );

  // Rows slide on re-sort / add / delete (the parent remounts this per day, so a new day doesn't animate);
  // deleted rows fade out in TxRow first.
  const listRef = React.useRef<HTMLDivElement>(null);
  useFlipList(listRef);

  return (
    <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3" style={{ scrollbarWidth: 'thin' }}>
      {dayTx.length === 0 && (
        <div className="h-full flex flex-col items-center justify-center text-ink-muted">
          <Inbox className="w-10 h-10 mb-3" />
          <p className="text-sm font-bold">ยังไม่มีรายการ</p>
          <p className="text-xs mt-1">พิมพ์ในฟอร์มด้านล่าง หรือเลือกจากรายการแนะนำ</p>
        </div>
      )}
      {SECTIONS.map(({ type, label, Icon, tone }) => {
        const rows = sortedTx.filter(t => rowType(t, catMap) === type);
        if (rows.length === 0) return null;
        return (
          <section key={type}>
            <p className="text-xs font-bold mb-1 flex items-center gap-1.5 text-ink-body">
              <Icon className={`w-4 h-4 ${tone}`} /> {label} ({rows.length})
            </p>
            <div className="border-t border-line">
              {rows.map(tx => (
                <TxRow
                  key={tx.id}
                  tx={tx}
                  type={type}
                  catObj={rowCategory(tx, catMap)}
                  assetName={tx.asset_id ? assetNames[tx.asset_id] : undefined}
                  isEditing={editingId === tx.id}
                  onEdit={onEdit}
                  onDeleteClick={handleDelete}
                />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
