// Using node:sqlite (built into Node 22+). No native compile, no prebuilt
// binary download — just works on Railway out of the box.
//
// API is close to better-sqlite3 but not identical:
//   - prepare().run/.get/.all all return plain-ish objects (null prototype)
//   - no transaction() helper, but BEGIN/COMMIT works
//   - rows from .run() expose lastInsertRowid

import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));

// On Railway, mount a volume at /data so the DB survives redeploys.
// Locally it sits in the server folder.
const dbPath = process.env.DB_PATH || join(here, '../../taskpulse.db');

export const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');
db.exec('PRAGMA busy_timeout = 5000');

const schema = readFileSync(join(here, 'schema.sql'), 'utf8');
db.exec(schema);

const membershipsSchema = db.prepare(
  "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'memberships'"
).get()?.sql || '';
const inviteTokensSchema = db.prepare(
  "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'invite_tokens'"
).get()?.sql || '';

if (membershipsSchema.includes("'lead'") || inviteTokensSchema.includes("'lead'")) {
  db.exec('PRAGMA foreign_keys = OFF');
  db.exec('BEGIN');
  try {
    db.exec('DROP INDEX IF EXISTS idx_invite_tokens_team');
    db.exec('ALTER TABLE memberships RENAME TO memberships_legacy');
    db.exec('ALTER TABLE invite_tokens RENAME TO invite_tokens_legacy');
    db.exec(schema);

    db.exec(`
      INSERT INTO memberships (id, team_id, user_id, role, joined_at)
      SELECT id, team_id, user_id,
             CASE WHEN role = 'lead' THEN 'admin' ELSE role END,
             joined_at
      FROM memberships_legacy
    `);
    db.exec(`
      INSERT INTO invite_tokens (id, team_id, token, role, created_by, created_at, expires_at, uses_left)
      SELECT id, team_id, token,
             CASE WHEN role = 'lead' THEN 'admin' ELSE role END,
             created_by, created_at, expires_at, uses_left
      FROM invite_tokens_legacy
    `);

    db.exec('DROP TABLE memberships_legacy');
    db.exec('DROP TABLE invite_tokens_legacy');
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
}

// Tiny helper because we use this pattern everywhere.
export function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
