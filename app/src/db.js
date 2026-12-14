/**
 * The Decision Ledger, stored in Forge SQL.
 *
 * Forge SQL gives every installation its own database. Tables are created by
 * "migrations": DDL statements queued with migrationRunner and applied once.
 * Forge normally applies them from a scheduled trigger (up to an hour after
 * install), so every entry point also calls ensureSchema() first: the first
 * request on a fresh install creates the tables, later calls are a no-op.
 */
import { sql, migrationRunner } from '@forge/sql';

const CREATE_DECISIONS = `CREATE TABLE IF NOT EXISTS decisions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  title VARCHAR(255) NOT NULL,
  decision TEXT NOT NULL,
  rationale TEXT,
  rejected TEXT,
  revisit_if TEXT,
  tags VARCHAR(512),
  owner VARCHAR(255),
  owner_account_id VARCHAR(128),
  decided_on DATE,
  source_url VARCHAR(1024),
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  superseded_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
)`;

const CREATE_STATUS_INDEX = `CREATE INDEX idx_decisions_status ON decisions (status)`;

// Each migration has a permanent name; Forge records which ones already ran.
const migrations = migrationRunner
  .enqueue('v001_create_decisions', CREATE_DECISIONS)
  .enqueue('v002_index_status', CREATE_STATUS_INDEX)
  // The app no longer stores Atlassian account IDs (no personal data);
  // clear any saved before that change. The column stays, always NULL.
  .enqueue('v003_clear_account_ids', 'UPDATE decisions SET owner_account_id = NULL');

let schemaReady = false;

/** Applies any pending migrations. Cheap after the first successful run. */
export const ensureSchema = async () => {
  if (schemaReady) return;
  await migrations.run();
  schemaReady = true;
};

/** Scheduled-trigger entry point (see manifest). */
export const runMigrations = async () => {
  try {
    await ensureSchema();
    console.log('Migrations applied');
  } catch (error) {
    console.error('Migration failed', error);
  }
};

// Columns returned to callers (camelCase names for JavaScript).
const COLUMNS = `id, title, decision, rationale, rejected, revisit_if AS revisitIf, tags,
  owner, decided_on AS decidedOn,
  source_url AS sourceUrl, status, superseded_by AS supersededBy`;

// Forge SQL returns dates as strings; keep just YYYY-MM-DD.
const clean = (row) => (row ? { ...row, decidedOn: row.decidedOn ? String(row.decidedOn).slice(0, 10) : null } : null);

/**
 * Inserts a decision and returns it with its new id.
 * Ids are assigned as highest + 1 rather than by AUTO_INCREMENT: Forge SQL
 * (TiDB) hands out auto-increment ids in large blocks, so ids would jump
 * from DEC-13 to DEC-30001. Retries once if two inserts race for an id.
 */
export const insertDecision = async (d, attempt = 0) => {
  await ensureSchema();
  const { rows } = await sql.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS next FROM decisions').execute();
  const id = Number(rows[0].next);
  try {
    await sql
      .prepare(
        `INSERT INTO decisions
          (id, title, decision, rationale, rejected, revisit_if, tags, owner, decided_on, source_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bindParams(
        id,
        d.title,
        d.decision,
        d.rationale ?? null,
        d.rejected ?? null,
        d.revisitIf ?? null,
        d.tags ?? null,
        d.owner ?? null,
        d.decidedOn ?? new Date().toISOString().slice(0, 10),
        d.sourceUrl ?? null
      )
      .execute();
  } catch (error) {
    if (attempt === 0 && /duplicate/i.test(String(error?.message ?? error))) return insertDecision(d, 1);
    throw error;
  }
  return getDecision(id);
};

/** Fetches one decision by id, or null. */
export const getDecision = async (id) => {
  await ensureSchema();
  const result = await sql.prepare(`SELECT ${COLUMNS} FROM decisions WHERE id = ?`).bindParams(Number(id)).execute();
  return clean(result.rows[0]);
};

/** Every decision with the given status, newest first (ledgers are small). */
export const listDecisions = async (status = 'active', limit = 500) => {
  await ensureSchema();
  // Forge SQL rejects a bound LIMIT, so it is inlined as a clamped integer.
  const max = Math.min(Math.max(Math.trunc(Number(limit)) || 500, 1), 1000);
  const result = await sql
    .prepare(`SELECT ${COLUMNS} FROM decisions WHERE status = ? ORDER BY decided_on DESC, id DESC LIMIT ${max}`)
    .bindParams(status)
    .execute();
  return result.rows.map(clean);
};

/** Every decision, active and superseded, newest first. */
export const listAllDecisions = async () => {
  await ensureSchema();
  const result = await sql
    .prepare(`SELECT ${COLUMNS} FROM decisions ORDER BY decided_on DESC, id DESC LIMIT 1000`)
    .execute();
  return result.rows.map(clean);
};

/** Marks an old decision as superseded by a newer one. */
export const markSuperseded = async (oldId, newId) => {
  await ensureSchema();
  await sql
    .prepare(`UPDATE decisions SET status = 'superseded', superseded_by = ? WHERE id = ?`)
    .bindParams(Number(newId), Number(oldId))
    .execute();
};
