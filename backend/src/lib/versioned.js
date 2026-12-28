import { pool } from '../db/pool.js';
import { HttpError } from './errors.js';
import { z } from './validate.js';

// Notes, the sketch and the brand guide are each saved as one document. Two
// people with the same one open would otherwise overwrite each other without
// either knowing. A client says which version it started from (`base`: the
// updated_at it last saw, or null for "there was nothing"), and a save that
// started from an old one is refused so the client can put the two together.
// Leaving `base` out saves regardless, as before.
export const baseSchema = z.union([z.iso.datetime(), z.null()]).optional();

const DOCS = { workspace_notes: 'content', canvases: 'scene', brand_kits: 'data' };

export async function saveVersioned(table, projectId, value, base) {
  const column = DOCS[table];
  if (!column) throw new Error(`Not a versioned document: ${table}`);
  // JavaScript dates stop at milliseconds and PostgreSQL's don't.
  const guard = base === undefined ? '' : `WHERE date_trunc('milliseconds', ${table}.updated_at) = $3::timestamptz`;
  const result = await pool.query(
    `INSERT INTO ${table} (project_id, ${column}, updated_at) VALUES ($1, $2, now())
     ON CONFLICT (project_id) DO UPDATE SET ${column} = $2, updated_at = now() ${guard}
     RETURNING ${column}, updated_at`,
    base === undefined ? [projectId, value] : [projectId, value, base]
  );
  if (!result.rows[0]) throw new HttpError(409, 'Someone else changed this while you had it open.', 'CHANGED_ELSEWHERE');
  return result.rows[0];
}
