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
  member: (db, { id }) =>
    db.admin.query(`INSERT INTO member (id, email, language) VALUES ($1, $2, 'bg')`, [
      id,
      `${id}@example.org`,
    ]),
  password: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO password (member_id, hash, changed_at) VALUES ($1, '$test$', now())`,
      [member.id],
    );
  },
  session: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO session (id, member_id, token_hash, kind, device, created_at, last_used_at,
         idle_seconds, expires_at, ends_at)
       VALUES ($1, $2, sha256('token'), 'web', 'Firefox, Windows', now(), now(),
         86400, now() + interval '1 day', now() + interval '1 week')`,
      [randomUUID(), member.id],
    );
  },
  address_proof: (db, { id }) =>
    db.admin.query(
      `INSERT INTO address_proof (id, purpose, email, language)
       VALUES ($1, 'new_password', $2, 'bg')`,
      [randomUUID(), `${id}@example.org`],
    ),
  phone_code: (db) =>
    db.admin.query(
      `INSERT INTO phone_code (id, phone, language) VALUES ($1, '+359881234567', 'bg')`,
      [randomUUID()],
    ),
  outside_identity: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO outside_identity (provider, subject, member_id, created_at)
       VALUES ('google', $1, $2, now())`,
      ['103547991597142817347', member.id],
    );
  },
  contact_code: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO contact_code (id, created_at, member_id, phone)
       VALUES ($1, now(), $2, '+359881234567')`,
      [randomUUID(), member.id],
    );
  },
  former_contact: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO former_contact (id, created_at, member_id, phone, changed, until)
       VALUES ($1, now(), $2, '+359881234567', 'phone', now() + interval '1 week')`,
      [randomUUID(), member.id],
    );
  },
  authenticator: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO authenticator (member_id, secret, created_at, confirmed_at, last_step)
       VALUES ($1, 'sealed', now(), now(), 1)`,
      [member.id],
    );
  },
  recovery_code: async (db, member) => {
    await PLANTERS['authenticator']?.(db, member);
    await db.admin.query(`INSERT INTO recovery_code (member_id, hash) VALUES ($1, '$test$')`, [
      member.id,
    ]);
  },
  half_session: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO half_session (id, created_at, member_id) VALUES ($1, now(), $2)`,
      [randomUUID(), member.id],
    );
  },
  passkey: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO passkey (id, member_id, credential, public_key, asked_at, device, created_at)
       VALUES ($1, $2, $3, 'half a key', now(), 'Firefox, Linux', now())`,
      [randomUUID(), member.id, `test-credential-${randomUUID()}`],
    );
  },
  account_notice: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO account_notice (id, created_at, member_id, kind)
       VALUES ($1, now(), $2, 'app_added')`,
      [randomUUID(), member.id],
    );
  },
  account_recovery: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO account_recovery (id, member_id, email, opened_at, opened_by, opened_check)
       VALUES ($1, $2, 'new@example.org', now(), $3, 'seen')`,
      [randomUUID(), member.id, randomUUID()],
    );
  },
  profile: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, 'Ана', '2030-01-01')`,
      [member.id],
    );
  },
  extra_allowance: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO extra_allowance (id, member_id, kind, amount, granted_at)
       VALUES ($1, $2, 'trees', 50, now())`,
      [randomUUID(), member.id],
    );
  },
  role_grant: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO role_grant (id, member_id, role, granted_at) VALUES ($1, $2, 'trusted', now())`,
      [randomUUID(), member.id],
    );
  },
  recovery_notice: async (db, member) => {
    await PLANTERS['account_recovery']?.(db, member);
    await db.admin.query(
      `INSERT INTO recovery_notice (id, created_at, recovery_id, kind, email)
       SELECT $1, now(), id, 'claimed', 'old@example.org' FROM account_recovery WHERE member_id = $2`,
      [randomUUID(), member.id],
    );
  },
  identity_code: (db, { id }) =>
    db.admin.query(
      `INSERT INTO identity_code (id, created_at, provider, subject, email, language)
       VALUES ($1, now(), 'google', '103547991597142817347', $2, 'bg')`,
      [randomUUID(), `${id}@example.org`],
    ),
  rate_limit: (db, { id }) =>
    db.admin.query(
      `INSERT INTO rate_limit (bucket, used, resets_at) VALUES ($1, 1, now() + interval '1 day')`,
      [id],
    ),
  consent_slip: (db) =>
    db.admin.query(
      `INSERT INTO consent_slip (id, created_at, code_hash, language, phone)
       VALUES ($1, now(), sha256('012345678901'), 'bg', '+359881234567')`,
      [randomUUID()],
    ),
  consent: (db, { id }) =>
    db.admin.query(
      `INSERT INTO consent (id, member_id, purpose, text_version, language, way, given_at)
       VALUES ($1, $2, 'news', 1, 'bg', 'tap', now())`,
      [randomUUID(), id],
    ),
  consent_withdrawal: async (db, member) => {
    await PLANTERS['consent']?.(db, member);
    await db.admin.query(
      `INSERT INTO consent_withdrawal (consent_id, withdrawn_at, way)
       SELECT id, now(), 'account' FROM consent`,
    );
  },
  news_reader: async (db, member) => {
    await PLANTERS['consent']?.(db, member);
    await db.admin.query(
      `INSERT INTO news_reader (consent_id, email) SELECT id, 'reader@example.org' FROM consent`,
    );
  },
};
