import 'dotenv/config';
import { createWriteStream } from 'node:fs';
import { mkdir, readdir, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { backupDigest, backupFileName, buildBackup } from '../src/lib/backup.ts';

/**
 * Writes one gzipped backup into BACKUP_DIR and removes files older than
 * BACKUP_RETENTION_DAYS. Run it from cron:
 *   0 3 * * * cd /srv/firegroom && npm run backup
 */
const BACKUP_DIR = process.env['BACKUP_DIR'] ?? path.join(process.cwd(), '.data', 'backups');
const RETENTION_DAYS = Number(process.env['BACKUP_RETENTION_DAYS'] ?? 14);

async function main() {
  await mkdir(BACKUP_DIR, { recursive: true });

  const file = await buildBackup();
  const target = path.join(BACKUP_DIR, backupFileName());
  await pipeline(Readable.from([file]), createWriteStream(target));

  console.log(`Backup written: ${target} (${(file.byteLength / 1024).toFixed(1)} KB, ${backupDigest(file)})`);

  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000;
  const entries = await readdir(BACKUP_DIR);
  let removed = 0;
  for (const entry of entries) {
    if (!entry.startsWith('firegroom-backup-')) continue;
    const full = path.join(BACKUP_DIR, entry);
    const info = await stat(full);
    if (info.mtimeMs < cutoff) {
      await unlink(full);
      removed += 1;
    }
  }
  console.log(`Removed ${removed} backup(s) older than ${RETENTION_DAYS} days.`);
}

main().catch((error) => {
  console.error('Backup failed:', error);
  process.exit(1);
});
