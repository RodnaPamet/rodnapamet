import { randomBytes, randomUUID } from 'node:crypto';
import type { Member } from '@rodnapamet/domain';
import type { TestDatabase } from './setup/database.ts';

/** The id without digits, because some of them could be an ЕГН, which no text may contain. */
const lettersOf = (id: string) =>
  id.replaceAll(/\d/gu, (digit) => 'ghijklmnop'.charAt(Number(digit)));

export const emailOf = ({ id }: Member) => `${lettersOf(id)}@example.org`;
export const nameOf = ({ id }: Member) => `Ана ${lettersOf(id)}`;
export const phoneOf = ({ id }: Member) =>
  `+35988${String(Number.parseInt(id.slice(-5), 16)).padStart(7, '0')}`;

/** Settlements with these ids, of which nothing else matters. */
export const plantSettlements = ({ admin }: Pick<TestDatabase, 'admin'>, ...ids: string[]) =>
  admin.query(
    `INSERT INTO settlement (id, name, name_latin, kind, status)
     SELECT id, 'Боженци', 'Bozhentsi', 'village', 'abandoned' FROM unnest($1::text[]) AS id
     ON CONFLICT DO NOTHING`,
    [ids],
  );

/**
 * A region with two municipalities, a land that two countries divide today, and seven settlements:
 * one of each sort in Трявна, one that belongs to another now, and none in Севлиево.
 */
export async function plantAreas({ admin }: Pick<TestDatabase, 'admin'>): Promise<void> {
  await admin.query(`
    INSERT INTO area (id, kind, name, name_latin, slug, part_of, country) VALUES
      ('GAB', 'region', 'Габрово', 'Gabrovo', 'gabrovo', NULL, 'BG'),
      ('GAB29', 'municipality', 'Севлиево', 'Sevlievo', NULL, 'GAB', 'BG'),
      ('GAB35', 'municipality', 'Трявна', 'Tryavna', NULL, 'GAB', 'BG'),
      ('makedoniya', 'land', 'Македония', 'Macedonia', 'makedoniya', NULL, NULL),
      ('Q1', 'municipality', 'Костур', 'Kostur', NULL, 'makedoniya', 'GR'),
      ('Q2', 'municipality', 'Охрид', 'Ohrid', NULL, 'makedoniya', 'MK')`);
  await admin.query(`
    INSERT INTO settlement
      (id, name, name_latin, kind, status, municipality, latitude, longitude, merged_into) VALUES
      ('11', 'Трявна', 'Tryavna', 'town', 'existing', 'GAB35', 42.87, 25.49, NULL),
      ('12', 'Белица', 'Belitsa', 'village', 'existing', 'GAB35', 42.9, 25.5, NULL),
      ('13', 'Пустото', 'Pustoto', 'village', 'abandoned', 'GAB35', 42.9, 25.6, NULL),
      ('14', 'Соколски манастир', 'Sokolski manastir', 'monastery', 'existing', 'GAB35', 42.8, 25.4, NULL),
      ('15', 'Горно Трявна', 'Gorno Tryavna', 'village', 'merged', 'GAB35', 42.87, 25.48, '11'),
      ('10000', 'Охрид', 'Ohrid', 'town', 'existing', 'Q2', 41.12, 20.8, NULL),
      ('10001', 'Загоричани', 'Zagorichani', 'village', 'abandoned', 'Q1', 40.6, 21.4, NULL)`);
}

/** The present names of the settlements of `plantAreas`, and one of former times, for the search. */
export async function plantNames({ admin }: Pick<TestDatabase, 'admin'>): Promise<void> {
  await admin.query(`
    INSERT INTO settlement_name (settlement, language, name, kind, source) VALUES
      ('11', 'bg', 'Трявна', 'present', 'register'),
      ('12', 'bg', 'Белица', 'present', 'register'),
      ('12', 'bg', 'Тревненци', 'former', 'wikidata'),
      ('10000', 'bg', 'Охрид', 'present', 'geonames'),
      ('10000', 'tr', 'Ohri', 'foreign', 'geonames')`);
  await admin.query(`
    INSERT INTO settlement_search
      (settlement, language, name, sound, before, bones, nearly, obscurity) VALUES
      ('11', 'bg', 'Трявна', 'triavna', '', 'trfn', '{triavna,travna,trivna}', 10),
      ('12', 'bg', 'Белица', 'belitsa', '', 'plts', '{belitsa}', 30),
      ('12', 'bg', 'Тревненци', 'trevnentsi', '', 'trfnnts', '{trevnentsi}', 30),
      ('10000', 'bg', 'Охрид', 'ohrid', '', 'ahrt', '{ohrid,ohri}', 25),
      ('10000', 'tr', 'Ohri', 'ohri', '', 'ahr', '{ohri}', 25)`);
}

/** One item for each member, however many rows need one. */
async function plantItem({ admin }: TestDatabase, member: Member): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    `SELECT id FROM archive_item WHERE member_id = $1`,
    [member.id],
  );
  if (rows[0]) return rows[0].id;
  const id = randomUUID();
  await admin.query(
    `INSERT INTO archive_item (id, member_id, kind, state, title, description, dated, date_edtf, earliest,
       latest, calendar, calendar_by, holder, institution, source, rights, rights_note, language,
       shows_living, interview, story, begun_at, changed_at, sent_at)
     VALUES ($1, $2, 'audio', 'in_review', 'Сватбата на баба Донка', 'Пред къщата в долната махала.',
       '3 март 1921', '1921-03-03', '1921-03-03', '1921-03-16', 'unknown', $2, 'institution',
       'Читалището в селото', 'От албума на леля', 'permission', 'Разрешено от читалището', 'bg', false,
       'story', 'custom', now(), now(), now())`,
    [id, member.id],
  );
  return id;
}

/** And one notification about it. */
async function plantNotification(db: TestDatabase, member: Member): Promise<string> {
  await PLANTERS['member']?.(db, member);
  const { rows } = await db.admin.query<{ id: string }>(
    `SELECT id FROM notification WHERE member_id = $1`,
    [member.id],
  );
  if (rows[0]) return rows[0].id;
  const id = randomUUID();
  await db.admin.query(
    `INSERT INTO notification (id, created_at, member_id, kind, item_id, seen_at)
     VALUES ($1, now(), $2, 'item_published', $3, now())`,
    [id, member.id, await plantItem(db, member)],
  );
  return id;
}

/** And one letter that tells it. */
async function plantRound({ admin }: TestDatabase, member: Member): Promise<string> {
  const { rows } = await admin.query<{ id: string }>(
    `SELECT id FROM notification_round WHERE member_id = $1`,
    [member.id],
  );
  if (rows[0]) return rows[0].id;
  const id = randomUUID();
  await admin.query(
    `INSERT INTO notification_round (id, made_at, member_id, channel, told_at)
     VALUES ($1, now(), $2, 'email', now())`,
    [id, member.id],
  );
  return id;
}

/** And one file for each member. */
async function plantFile(db: TestDatabase, member: Member): Promise<string> {
  const { rows } = await db.admin.query<{ id: string }>(
    `SELECT id FROM archive_file WHERE member_id = $1`,
    [member.id],
  );
  if (rows[0]) return rows[0].id;
  const id = randomUUID();
  await db.admin.query(
    `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, upload,
       begun_at, touched_at, arrived_at, checked_at, width, height, checksum)
     VALUES ($1, $2, $3, 1, 'image/jpeg', 4000000, sha256('a photograph'), 'ready', 'an upload', now(),
       now(), now(), now(), 4000, 3000, sha256('the whole photograph'))`,
    [id, await plantItem(db, member), member.id],
  );
  return id;
}

/** What a program has read in that file. */
async function plantText(db: TestDatabase, member: Member): Promise<string> {
  const file = await plantFile(db, member);
  await db.admin.query(
    `INSERT INTO archive_text (file_id, page, body, hides_number)
     VALUES ($1, 1, 'Протоколь отъ сьбранието', false) ON CONFLICT DO NOTHING`,
    [file],
  );
  return file;
}

/**
 * Puts a row that belongs to this member into each table. The same rows can be there already, because
 * some tables need another one first. Rule R5 tries to reach these rows as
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
       SELECT 'test', position, aggregate_id FROM outbox ON CONFLICT DO NOTHING`,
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
  contact_message: (db, member) =>
    db.admin.query(
      `INSERT INTO contact_message (id, name, email, text, language, member_id)
       VALUES ($1, $2, $3, 'Здравейте!', 'bg', $4)`,
      [randomUUID(), nameOf(member), emailOf(member), member.id],
    ),
  // One with an answer. What still waits for ours outlives the account.
  data_request: (db, member) =>
    db.admin.query(
      `INSERT INTO data_request (id, created_at, name, email, language, subject, wish, details,
         confirmed_at, answer_by, closed_at, closed_by, outcome, answer)
       VALUES ($1, now(), $2, $3, 'bg', 'self', 'copy', 'Моля за копие.',
         now(), current_date + 30, now(), $4, 'done', 'Ето го.')`,
      [randomUUID(), nameOf(member), emailOf(member), randomUUID()],
    ),
  member: (db, member) =>
    db.admin.query(
      `INSERT INTO member (id, email, phone, phone_proved_at, language)
       VALUES ($1, $2, $3, now(), 'bg') ON CONFLICT DO NOTHING`,
      [member.id, emailOf(member), phoneOf(member)],
    ),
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
       VALUES ($1, $2, sha256($3::text::bytea), 'web', 'Firefox, Windows', now(), now(),
         86400, now() + interval '1 day', now() + interval '1 week')`,
      [randomUUID(), member.id, `token of ${member.id}`],
    );
  },
  address_proof: (db, member) =>
    db.admin.query(
      `INSERT INTO address_proof (id, purpose, email, language)
       VALUES ($1, 'new_password', $2, 'bg')`,
      [randomUUID(), emailOf(member)],
    ),
  phone_code: (db, member) =>
    db.admin.query(`INSERT INTO phone_code (id, phone, language) VALUES ($1, $2, 'bg')`, [
      randomUUID(),
      phoneOf(member),
    ]),
  outside_identity: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO outside_identity (provider, subject, member_id, created_at)
       VALUES ('google', $1, $2, now())`,
      [`subject of ${member.id}`, member.id],
    );
  },
  contact_code: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO contact_code (id, created_at, member_id, phone)
       VALUES ($1, now(), $2, $3)`,
      [randomUUID(), member.id, phoneOf(member)],
    );
  },
  former_contact: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO former_contact (id, created_at, member_id, phone, changed, until)
       VALUES ($1, now(), $2, $3, 'phone', now() + interval '1 week')`,
      [randomUUID(), member.id, phoneOf(member)],
    );
  },
  authenticator: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO authenticator (member_id, secret, created_at, confirmed_at, last_step)
       VALUES ($1, 'sealed', now(), now(), 1) ON CONFLICT DO NOTHING`,
      [member.id],
    );
  },
  recovery_code: async (db, member) => {
    await PLANTERS['authenticator']?.(db, member);
    await db.admin.query(`INSERT INTO recovery_code (member_id, hash) VALUES ($1, '$test$')`, [
      member.id,
    ]);
  },
  push_device: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    const session = randomUUID();
    await db.admin.query(
      `INSERT INTO session (id, member_id, token_hash, kind, device, created_at, last_used_at,
         idle_seconds, expires_at, ends_at)
       VALUES ($1, $2, $3, 'app', 'Pixel 9', now(), now(), 2592000, now() + interval '30 days',
         now() + interval '180 days')`,
      [session, member.id, randomBytes(32)],
    );
    await db.admin.query(
      `INSERT INTO push_device (session_id, member_id, platform, token, added_at)
       VALUES ($1, $2, 'android', $3, now())`,
      [session, member.id, randomUUID()],
    );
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
       VALUES ($1, $2, $3, now(), $4, 'seen') ON CONFLICT DO NOTHING`,
      [randomUUID(), member.id, `new-${emailOf(member)}`, randomUUID()],
    );
  },
  profile: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, $2, '2030-01-01')`,
      [member.id, nameOf(member)],
    );
  },
  departure: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO departure (member_id, due_at) VALUES ($1, now() + interval '14 days')`,
      [member.id],
    );
  },
  old_account: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query('INSERT INTO old_account (id, member_id, name) VALUES ($1, $2, $3)', [
      randomUUID(),
      member.id,
      nameOf(member),
    ]);
  },
  extra_allowance: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO extra_allowance (id, member_id, kind, amount, granted_at)
       VALUES ($1, $2, 'trees', 50, now())`,
      [randomUUID(), member.id],
    );
  },
  area: (db) =>
    db.admin.query(
      `INSERT INTO area (id, kind, name, name_latin, slug)
       VALUES ('GAB', 'region', 'Габрово', 'Gabrovo', 'gabrovo') ON CONFLICT DO NOTHING`,
    ),
  settlement: (db) => plantSettlements(db, '1'),
  settlement_name: async (db) => {
    await plantSettlements(db, '1');
    await db.admin.query(
      `INSERT INTO settlement_name (settlement, language, name, kind, source, sound)
       VALUES ('1', 'bg', 'Старо име', 'former', 'wikidata', 'staroime') ON CONFLICT DO NOTHING`,
    );
  },
  settlement_search: async (db, member) => {
    await PLANTERS['settlement_name']?.(db, member);
    await db.admin.query(
      `INSERT INTO settlement_search (settlement, sound, before, language, name, bones, nearly,
         obscurity)
       VALUES ('1', 'staroime', '', 'bg', 'Старо име', 'starm', '{staroime}', 30)
       ON CONFLICT DO NOTHING`,
    );
  },
  settlement_version: async (db) => {
    await plantSettlements(db, '1');
    await db.admin.query(
      `INSERT INTO settlement_version (settlement, number, content, made_at)
       VALUES ('1', 1, '{"ours": null, "point": null, "names": [], "history": null}', now())
       ON CONFLICT DO NOTHING`,
    );
    // The page is at least one version further, otherwise there would be no older one.
    await db.admin.query(`UPDATE settlement SET version = 2 WHERE id = '1'`);
  },
  correction: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantSettlements(db, '1');
    const history = { text: 'Селото е на пътя за пазара.', source: 'Баба ми' };
    await db.admin.query(
      `INSERT INTO correction (id, member_id, settlement, changes, source, sent_at, state,
         decided_at, decided_by, reason)
       VALUES ($1, $2, '1', $3, 'Баба ми', now(), 'declined', now(), $4, 'Пише го вече.')`,
      [randomUUID(), member.id, { history: { before: null, after: history } }, randomUUID()],
    );
  },
  notification: async (db, member) => {
    await plantNotification(db, member);
  },
  notification_round: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantRound(db, member);
  },
  notification_delivery: async (db, member) => {
    const notification = await plantNotification(db, member);
    await db.admin.query(
      `INSERT INTO notification_delivery (notification_id, channel, member_id, due_at, round_id)
       VALUES ($1, 'email', $2, now(), $3)`,
      [notification, member.id, await plantRound(db, member)],
    );
  },
  notification_wish: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO notification_wish (member_id, topic, channel, pace)
       VALUES ($1, 'suggestions', 'email', 'never')`,
      [member.id],
    );
  },
  quiet_hours: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO quiet_hours (member_id, time_zone, from_hour, until_hour)
       VALUES ($1, 'America/Chicago', 22, 9)`,
      [member.id],
    );
  },
  steward_application: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantSettlements(db, '1');
    await db.admin.query(
      `INSERT INTO steward_application (id, member_id, settlement, why, sent_at, state,
         decided_at, decided_by, reason)
       VALUES ($1, $2, '1', 'Родът ми е оттам и ходя всяко лято.', now(), 'declined', now(), $3, 'Мястото си има пазител.')`,
      [randomUUID(), member.id, randomUUID()],
    );
  },
  missing_place: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantSettlements(db, '1');
    await db.admin.query(
      `INSERT INTO missing_place (id, member_id, name, kind, status, near, history, source, sent_at,
         state, decided_at, decided_by, reason)
       VALUES ($1, $2, 'Долна махала', 'quarter', 'abandoned', '1', 'Изселили са се до един.',
         'Баба ми', now(), 'declined', now(), $3, 'Това е част от селото.')`,
      [randomUUID(), member.id, randomUUID()],
    );
  },
  archive_item: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantItem(db, member);
  },
  item_views: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query('INSERT INTO item_views (item_id, member_id, views) VALUES ($1, $2, 3)', [
      await plantItem(db, member),
      member.id,
    ]);
  },
  item_link: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO item_link (id, item_id, member_id, hash, made_at, ends_at)
       VALUES (gen_random_uuid(), $1, $2, sha256(gen_random_uuid()::text::bytea), now(), now() + interval '14 days')`,
      [await plantItem(db, member), member.id],
    );
  },
  archive_item_settlement: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantSettlements(db, '1');
    await db.admin.query(
      `INSERT INTO archive_item_settlement (item_id, member_id, settlement) VALUES ($1, $2, '1')`,
      [await plantItem(db, member), member.id],
    );
  },
  archive_file: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantFile(db, member);
  },
  archive_page: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      'INSERT INTO archive_page (file_id, number, width, height) VALUES ($1, 1, 1838, 2600)',
      [await plantFile(db, member)],
    );
  },
  archive_text: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantText(db, member);
  },
  text_version: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO text_version (file_id, page, number, body, is_checked, made_at)
       VALUES ($1, 1, 2, 'Протоколъ отъ събранието', true, now())`,
      [await plantText(db, member)],
    );
  },
  text_correction: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    const changes = [
      { at: 0, before: ['Протоколь отъ сьбранието'], after: ['Протоколъ отъ събранието'] },
    ];
    await db.admin.query(
      `INSERT INTO text_correction (id, member_id, file_id, page, version, changes, is_whole, sent_at, state,
         decided_at, decided_by, reason)
       VALUES ($1, $2, $3, 1, 1, $4, true, now(), 'declined', now(), $5, 'На снимката е друго.')`,
      [randomUUID(), member.id, await plantText(db, member), JSON.stringify(changes), randomUUID()],
    );
  },
  item_review: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO item_review (item_id, member_id, reviewer, taken_at, until)
       VALUES ($1, $2, $3, now(), now() + interval '1 day')`,
      [await plantItem(db, member), member.id, randomUUID()],
    );
  },
  item_decision: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO item_decision (id, item_id, member_id, decided_at, decided_by, outcome, reasons, words)
       VALUES ($1, $2, $3, now(), $4, 'sent_back', '{facts_unclear,other}', 'Напиши кой е снимал.')`,
      [randomUUID(), await plantItem(db, member), member.id, randomUUID()],
    );
  },
  item_takedown: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO item_takedown (id, item_id, member_id, ground, cause, explanation, taken_down_at, taken_down_by)
       VALUES ($1, $2, $3, 'law', 'report', 'Снимката е от книга, която още не е свободна.', now(), $4)`,
      [randomUUID(), await plantItem(db, member), member.id, randomUUID()],
    );
  },
  item_seal: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO item_seal (item_id, member_id, sealed_at, sealed_by, explanation, kept, files, keep_until)
       VALUES ($1, $2, now(), $3, 'Something that only the police should look at.', '{"title": "Something"}', $4,
         now() + interval '1 year')`,
      [randomUUID(), member.id, randomUUID(), [randomUUID()]],
    );
  },
  report: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO report (id, created_at, item_id, member_id, kind, explanation, name, email, language, hid_at)
       VALUES ($1, now(), $2, $3, 'alive', 'Момичето отляво е жива.', $4, $5, 'bg', now())`,
      [randomUUID(), await plantItem(db, member), member.id, nameOf(member), emailOf(member)],
    );
  },
  person_mention: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, born_in, x, y)
       VALUES ($1, $2, $3, 'shown', 'баба Донка', 'deceased', $3, 1901, 420, 310)`,
      [randomUUID(), await plantItem(db, member), member.id],
    );
  },
  recognition: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO recognition (id, file_id, member_id, name, born_in, x, y, known_from, sent_at)
       VALUES ($1, $2, $3, 'дядо Кольо', 1899, 180, 290, 'relative', now())`,
      [randomUUID(), await plantFile(db, member), member.id],
    );
  },
  speaker: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await plantSettlements(db, '1');
    const [id, item, file] = [
      randomUUID(),
      await plantItem(db, member),
      await plantFile(db, member),
    ];
    await db.admin.query(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, born_in)
       VALUES ($1, $2, $3, 'speaks', 'баба Гана', 'living', $3, 1948)`,
      [id, item, member.id],
    );
    await db.admin.query(
      `INSERT INTO speaker (id, item_id, member_id, position, age, relation, home, shown_as, consent_id,
         named_id, heard_in, heard_from, heard_to)
       VALUES ($1, $2, $3, 1, 78, 'grandparent', '1', 'initials', $4, $5, $6, 3, 21)`,
      [id, item, member.id, randomUUID(), randomUUID(), file],
    );
  },
  recording_chapter: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO recording_chapter (file_id, second, item_id, member_id, question, title)
       VALUES ($1, 95, $2, $3, 1, 'За седянката')`,
      [await plantFile(db, member), await plantItem(db, member), member.id],
    );
  },
  role_grant: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO role_grant (id, member_id, role, granted_at) VALUES ($1, $2, 'trusted', now())`,
      [randomUUID(), member.id],
    );
  },
  suspension: async (db, member) => {
    await PLANTERS['member']?.(db, member);
    await db.admin.query(
      `INSERT INTO suspension (id, member_id, ground, cause, explanation, began_at, began_by)
       VALUES ($1, $2, 'rules', 'report', 'What this member did, in a sentence.', now(), $3)`,
      [randomUUID(), member.id, randomUUID()],
    );
  },
  recovery_notice: async (db, member) => {
    await PLANTERS['account_recovery']?.(db, member);
    await db.admin.query(
      `INSERT INTO recovery_notice (id, created_at, recovery_id, kind, email)
       SELECT $1, now(), id, 'claimed', $2 FROM account_recovery WHERE member_id = $3`,
      [randomUUID(), `old-${emailOf(member)}`, member.id],
    );
  },
  identity_code: (db, member) =>
    db.admin.query(
      `INSERT INTO identity_code (id, created_at, provider, subject, email, language)
       VALUES ($1, now(), 'google', '103547991597142817347', $2, 'bg')`,
      [randomUUID(), emailOf(member)],
    ),
  // The real name of a bucket is sealed, so that it leads to nobody.
  archive_entry: async (db, member) => {
    await PLANTERS['archive_item']?.(db, member);
    await db.admin.query(
      `INSERT INTO archive_entry (item_id, published_at, facets, words, asked_at)
       SELECT id, now(), '{kind:photo}', '''house'':1A'::tsvector, now() FROM archive_item WHERE member_id = $1 LIMIT 1`,
      [member.id],
    );
  },
  yearly_figure: (db) =>
    db.admin.query(
      "INSERT INTO yearly_figure (year, name, count) SELECT 2027 + count(*), 'removal', 3 FROM yearly_figure",
    ),
  rate_limit: (db) =>
    db.admin.query(
      `INSERT INTO rate_limit (bucket, used, resets_at) VALUES ($1, 1, now() + interval '1 day')`,
      [randomUUID()],
    ),
  consent_slip: (db, member) =>
    db.admin.query(
      `INSERT INTO consent_slip (id, created_at, code_hash, language, phone)
       VALUES ($1, now(), sha256($2::text::bytea), 'bg', $3)`,
      [randomUUID(), `code of ${member.id}`, phoneOf(member)],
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
       SELECT id, now(), 'account' FROM consent
       WHERE member_id = $1 AND id NOT IN (SELECT consent_id FROM news_reader)`,
      [member.id],
    );
  },
  news_reader: async (db, member) => {
    await PLANTERS['consent']?.(db, member);
    await db.admin.query(
      `INSERT INTO news_reader (consent_id, email) SELECT id, $1 FROM consent WHERE member_id = $2`,
      [emailOf(member), member.id],
    );
  },
};

/** Something of this member in every table. What needs another table comes first and brings it along. */
export async function plantEverywhere(db: TestDatabase, member: Member): Promise<void> {
  for (const plant of Object.values(PLANTERS).toReversed()) await plant(db, member);
}
