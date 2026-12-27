import fs from 'node:fs';
import path from 'node:path';
import db from '../config/db';
import { log } from '../utils/logger';

export interface BackupResult {
  success: boolean;
  filename: string;
  masterCreated: boolean;
}

export interface BackupFileInfo {
  name: string;
  size: number;
  createdAt: Date;
}

const RETENTION_DAYS = 7;

class BackupService {
  private getBackupDir(): string {
    // BACKUP_DIR lets tests (like DB_PATH) stay away from the real backups, which pruning deletes from
    return process.env.BACKUP_DIR || path.join(__dirname, '../../backups');
  }

  private getLocalDateStr(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }

  private getLocalMonthStr(date: Date): string {
    return this.getLocalDateStr(date).substring(0, 7);
  }

  private pruneOldBackups(backupDir: string, now: Date): void {
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - RETENTION_DAYS);
    const cutoffStr = this.getLocalDateStr(cutoff);

    for (const file of fs.readdirSync(backupDir)) {
      const match = /^backup-(\d{4}-\d{2}-\d{2})\.db$/.exec(file);
      if (match && match[1] < cutoffStr) {
        fs.unlinkSync(path.join(backupDir, file));
        log.info('backup', `ลบไฟล์สำรองเก่ากว่า ${RETENTION_DAYS} วัน: ${file}`);
      }
    }
  }

  async createBackup(): Promise<BackupResult> {
    const backupDir = this.getBackupDir();

    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const now = new Date();

    // Dated daily snapshot: backup-2026-09-18.db (unambiguous, self-sorting)
    const backupFileName = `backup-${this.getLocalDateStr(now)}.db`;
    const backupPath = path.join(backupDir, backupFileName);

    // better-sqlite3 native backup method
    await db.backup(backupPath);

    // Dated monthly snapshot, kept permanently: Cashflow-2026-09.db
    const monthStr = this.getLocalMonthStr(now);
    const monthlyFileName = `Cashflow-${monthStr}.db`;
    const monthlyPath = path.join(backupDir, monthlyFileName);
    let masterCreated = false;

    if (!fs.existsSync(monthlyPath)) {
      await db.backup(monthlyPath);
      masterCreated = true;
      log.info('backup', `สร้างไฟล์สำรองประจำเดือน ${monthlyFileName}`);
    }

    // Master snapshot: no date, always overwritten with the latest state
    await db.backup(path.join(backupDir, 'Cashflow.db'));

    this.pruneOldBackups(backupDir, now);

    log.info('backup', `สำรองข้อมูลแล้ว ${backupFileName}`);

    return {
      success: true,
      filename: backupFileName,
      masterCreated
    };
  }

  /**
   * Keep the backup made just before a schema upgrade: `pre-upgrade-<date>.db`, never pruned.
   * The first copy of the day wins, because after a failed upgrade the later ones hold the damaged data.
   */
  keepPreUpgradeCopy(filename: string): void {
    const backupDir = this.getBackupDir();
    const kept = `pre-upgrade-${this.getLocalDateStr(new Date())}.db`;
    if (fs.existsSync(path.join(backupDir, kept))) return;
    try {
      fs.copyFileSync(path.join(backupDir, filename), path.join(backupDir, kept));
      log.info('backup', `เก็บสำเนาก่อนอัปเกรดตาราง ${kept}`);
    } catch (err) {
      log.warn('backup', 'เก็บสำเนาก่อนอัปเกรดตารางไม่สำเร็จ:', err);
    }
  }

  /** Snapshot taken right before a wipe. Own file name so later backups (startup/manual) can't overwrite it, and pruning ignores it. */
  async createPreResetBackup(): Promise<string> {
    const backupDir = this.getBackupDir();
    fs.mkdirSync(backupDir, { recursive: true });
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const time = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
    const filename = `pre-reset-${this.getLocalDateStr(now)}-${time}.db`;
    await db.backup(path.join(backupDir, filename));
    log.info('backup', `สำรองก่อนล้างข้อมูล ${filename}`);
    return filename;
  }

  listBackups(): BackupFileInfo[] {
    const backupDir = this.getBackupDir();

    if (!fs.existsSync(backupDir)) {
      return [];
    }

    return fs.readdirSync(backupDir)
      .filter(f => f.endsWith('.db'))
      .map(f => {
        const fullPath = path.join(backupDir, f);
        const stat = fs.statSync(fullPath);
        return {
          name: f,
          size: stat.size,
          createdAt: stat.mtime
        };
      })
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
}

export default new BackupService();
