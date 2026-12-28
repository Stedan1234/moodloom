// Put a backup back, into the empty database and uploads folder this server
// is pointed at. Usage:
//   npm run migrate                          (creates the empty tables)
//   npm run restore-backup                   (the newest)
//   npm run restore-backup -- 2026-12-28     (one from that day)
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { openBucket } from '../lib/objectStore.js';
import { restoreBackup } from '../services/backup.js';

if (!config.backup) {
  console.error('Set the BACKUP_* variables first (see .env.example).');
  process.exit(1);
}
try {
  const done = await restoreBackup(openBucket(config.backup), process.argv[2] || 'latest');
  console.log(`Restored ${done.key}: ${Object.entries(done.counts).map(([t, n]) => `${n} ${t}`).join(', ')}, and ${done.files} files.`);
} catch (err) {
  console.error(`Nothing was restored to the database: ${err.message}`);
  process.exitCode = 1;
}
await pool.end();
