import { randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import type { TestDatabase } from './setup/database.ts';

/**
 * Puts a row that belongs to this member into each table. Rule R5 tries to reach these rows as
 * somebody else, so a new table needs a planter here before its tests can pass.
 */
export const PLANTERS: Record<string, (db: TestDatabase, member: Member) => Promise<unknown>> = {
  outbox: (db, { id }) =>
    db.admin.query(
      `INSERT INTO outbox (id, aggregate_type, aggregate_id, name, member_id)
       VALUES ($1, 'test', $1, 'test.happened', $2)`,
      [randomUUID(), id],
    ),
  delivery: async (db, member) => {
    await PLANTERS['outbox']?.(db, member);
    await db.admin.query(
      `INSERT INTO delivery (consumer, position, aggregate_id)
       SELECT 'test', position, aggregate_id FROM outbox`,
    );
  },
  audit_log: (db, { id }) =>
    db.admin.query(`INSERT INTO audit_log (id, action, member_id) VALUES ($1, 'test', $2)`, [
      randomUUID(),
      id,
    ]),
  idempotency_key: (db, { id }) =>
    db.admin.query(
      `INSERT INTO idempotency_key (member_id, key, request_hash, expires_at)
       VALUES ($1, 'k', 'x', now() + interval '1 day')`,
      [id],
    ),
  contact_message: (db, { id }) =>
    db.admin.query(
      `INSERT INTO contact_message (id, name, email, text, language, member_id)
       VALUES ($1, 'Ана', 'ana@example.org', 'Здравейте!', 'bg', $2)`,
      [randomUUID(), id],
    ),
  rate_limit: (db, { id }) =>
    db.admin.query(
      `INSERT INTO rate_limit (bucket, used, resets_at) VALUES ($1, 1, now() + interval '1 day')`,
      [id],
    ),
};
