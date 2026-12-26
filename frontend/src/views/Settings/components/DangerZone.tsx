import { memo, useState } from 'react';
import { AlertCircle, Trash2 } from 'lucide-react';
import SectionCard from './SectionCard';

const DANGER_ICON = <AlertCircle className="w-4 h-4" />;
const PHRASE = 'ลบทั้งหมด';

/** Wipes every transaction. Typed confirmation, not a second click: a double click must never get through. */
const DangerZone = memo(({ handleDeleteAllData }: { handleDeleteAllData: () => unknown }) => {
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = typed.trim() === PHRASE && !busy;

  const wipe = async () => {
    if (!ready) return;
    setBusy(true);
    await handleDeleteAllData();
    setTyped('');
    setBusy(false);
  };

  return (
    <SectionCard accentColor="danger" icon={DANGER_ICON} title="ล้างข้อมูลทั้งหมด">
      <div className="px-4 py-3.5 text-xs leading-relaxed text-ink-body">
        <p><strong className="text-danger">ลบ:</strong> รายการทุกเดือน ประเภทวันและโน้ตที่ลงไว้ในปฏิทิน และประวัติมูลค่าพอร์ต</p>
        <p><strong className="text-ink-display">ไม่ลบ:</strong> หมวดหมู่ กลุ่ม งบประมาณ ประเภทวัน สินทรัพย์ รายการนับวัน และการตั้งค่าอื่น</p>
        <p className="mt-1 text-[11px] text-ink-muted">
          ในแอปไม่มีปุ่มกู้คืน แต่ระบบจะสำรองไฟล์ <span className="font-mono">pre-reset-….db</span> ไว้ใน <span className="font-mono">backend/backups</span> ก่อนลบทุกครั้ง ถ้าสำรองไม่สำเร็จจะไม่ลบ
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label htmlFor="wipe-phrase">พิมพ์ <strong className="text-ink-display">{PHRASE}</strong> เพื่อยืนยัน</label>
          <input id="wipe-phrase" type="text" autoComplete="off" value={typed} disabled={busy} onChange={e => setTyped(e.target.value)}
            className="w-36 px-2 py-1.5 border border-line rounded-sm text-[13px] text-ink-display" />
          <button type="button" onClick={wipe} disabled={!ready}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold border rounded-sm bg-danger-active text-on-accent border-danger-active cursor-pointer disabled:bg-surface disabled:text-ink-muted disabled:cursor-not-allowed">
            <Trash2 className="w-4 h-4" /> {busy ? 'กำลังลบ…' : 'ล้างข้อมูลทั้งหมด'}
          </button>
        </div>
      </div>
    </SectionCard>
  );
});

export default DangerZone;
