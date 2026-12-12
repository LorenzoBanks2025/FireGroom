import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { restoreBackup } from '../src/lib/backup.ts';

/**
 * Replaces the studio data with one backup file.
 * Usage: npm run backup:restore -- .data/backups/firegroom-backup-....json.gz --yes
 */
async function main() {
  const args = process.argv.slice(2).filter((arg) => arg !== '--');
  const file = args.find((arg) => !arg.startsWith('-'));
  const confirmed = args.includes('--yes');

  if (!file) {
    console.error('Usage: npm run backup:restore -- <file.json.gz> --yes');
    process.exit(1);
  }
  if (!confirmed) {
    console.error('This clears the current studio data. Add --yes to confirm.');
    process.exit(1);
  }

  const data = await readFile(file);
  const result = await restoreBackup(data);
  console.log(`Restored backup from ${result.createdAt}.`);
  for (const [table, count] of Object.entries(result.rows)) {
    console.log(`  ${table}: ${count} row(s)`);
  }
}

main().catch((error) => {
  console.error('Restore failed:', error);
  process.exit(1);
});
