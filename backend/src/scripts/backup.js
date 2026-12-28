// Take a backup now.  Usage:  npm run backup
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import { runBackup } from '../services/backup.js';

if (!config.backup) {
  console.error('Set the BACKUP_* variables first (see .env.example).');
  process.exit(1);
}
const done = await runBackup().catch(() => process.exit(1));
if (!done) console.log('Another backup is already running.');
await pool.end();
