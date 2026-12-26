import { useEffect, useState } from 'react';
import { DatabaseBackup } from 'lucide-react';
import { backupService } from '@/services/api';
import SectionCard from './SectionCard';

const ICON = <DatabaseBackup className="w-4 h-4" />;
const when = (iso: string) => new Date(iso).toLocaleString('th-TH-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short' });

type State = { at?: string | null; busy?: boolean; done?: string; error?: string };

/** Copy the database now. The server also does it on every start. */
export default function BackupCard() {
  const [s, setS] = useState<State>({});

  useEffect(() => {
    let gone = false;
    backupService.list()
      .then(files => { if (!gone) setS(prev => ({ ...prev, at: files[0]?.createdAt ?? null })); })
      .catch(() => {}); // only the "latest" line is missing
    return () => { gone = true; };
  }, []);

  const run = async () => {
    setS(prev => ({ at: prev.at, busy: true }));
    try {
      const { filename } = await backupService.create();
      const files = await backupService.list().catch(() => []);
      setS(prev => ({ at: files[0]?.createdAt ?? prev.at, done: filename }));
    } catch (err) {
      setS(prev => ({ at: prev.at, error: `สำรองไม่สำเร็จ: ${(err as Error).message}` }));
    }
  };

  return (
    <SectionCard accentColor="neutral" icon={ICON} title="สำรองข้อมูล">
      <div className="px-4 py-3.5 flex items-center justify-between gap-4">
        <div className="text-xs leading-relaxed text-ink-body">
          <p>เก็บสำเนาข้อมูลทั้งหมดไว้ในโฟลเดอร์ <span className="font-mono text-ink-display">backend/backups</span> ระบบทำให้เองทุกครั้งที่เปิดเซิร์ฟเวอร์</p>
          <p className="text-[11px] text-ink-muted">เก็บรายวันย้อนหลัง 7 วัน และรายเดือนตลอดไป สำรองซ้ำในวันเดียวกันจะเขียนทับไฟล์ของวันนั้น</p>
          <p role="status" className="mt-1 text-[11px] font-semibold text-ink-display">
            {s.done ? `สำรองแล้ว: ${s.done}` : s.at ? `ล่าสุด ${when(s.at)}` : s.at === null ? 'ยังไม่มีไฟล์สำรอง' : ''}
          </p>
          {s.error && <p role="alert" className="mt-1 text-[11px] font-bold text-danger">{s.error}</p>}
        </div>
        <button type="button" onClick={run} disabled={s.busy}
          className="shrink-0 px-4 py-2 text-xs font-bold border border-line-strong rounded-sm bg-canvas text-ink-display hover:bg-surface-hover cursor-pointer disabled:opacity-50 disabled:cursor-default">
          {s.busy ? 'กำลังสำรอง…' : 'สำรองข้อมูลตอนนี้'}
        </button>
      </div>
    </SectionCard>
  );
}
