import pg from 'pg';
import { LOCAL } from './server.ts';

/** Two items of the archive that everybody may see. The people in them are made up. */
export const EXAMPLES = {
  /** A photograph with something written on its back. */
  photo: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80',
  /** A book of 120 pages, of which a program has read the first. */
  book: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a81',
};

const MEMBER = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a82';

/**
 * Puts them into the database at an address, as the administrator of its server. The site itself could
 * not: what it adds waits for the answers of the member and for our team.
 */
export async function plantExamplesAt(database: string, settlement: string): Promise<void> {
  const server = new URL(process.env['ADMIN_DATABASE_URL'] ?? LOCAL);
  server.pathname = new URL(database).pathname;
  const admin = new pg.Client({ connectionString: server.href });
  await admin.connect();
  try {
    await plantExamples(admin, settlement);
  } finally {
    await admin.end();
  }
}

/** Puts them into a database, once, as if they came from this village. */
export async function plantExamples(admin: pg.Client, settlement: string): Promise<void> {
  const { photo, book } = EXAMPLES;
  const run = (sql: string, ...values: readonly string[]) => admin.query(sql, [...values]);
  await run(
    `INSERT INTO member (id, email, language) VALUES ($1, 'examples@example.org', 'bg')
     ON CONFLICT DO NOTHING`,
    MEMBER,
  );
  const { rowCount } = await run(
    `INSERT INTO archive_item (id, member_id, kind, state, title, description, dated, date_edtf, earliest,
       latest, calendar, calendar_by, holder, institution, source, rights, rights_note,
       language, shows_living,
       begun_at, changed_at, sent_at, published_at)
     VALUES
       ($1, $3, 'photo', 'published', 'Сватбата на баба Донка',
         E'Пред къщата в долната махала, след венчавката.\\n\\nНа гърба пише кой е дошъл от другите села.',
         '3 март 1911', '1911-03-03', '1911-03-03', '1911-03-16', 'julian', $3, 'contributor', NULL,
         'От албума на леля Стана', 'expired', 'По-стара е от сто години', NULL, false, now(), now(), now(), now()),
       ($2, $3, 'book', 'published', 'Песни от нашия край', NULL, '1903', '1903', '1903-01-01',
         '1903-12-31', NULL, NULL, 'institution', 'Читалището в селото', 'Печатница „Примерна“, 1903',
         'expired', 'Авторът е починал през 1920 г.', 'bg', false, now(), now(), now(), now())
     ON CONFLICT DO NOTHING`,
    ...[photo, book, MEMBER],
  );
  if (!rowCount) return;
  await run(
    `INSERT INTO archive_item_settlement (item_id, member_id, settlement)
     SELECT item, $3, $4 FROM unnest(ARRAY[$1, $2]::uuid[]) AS item`,
    ...[photo, book, MEMBER, settlement],
  );
  await run(
    `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, upload,
       begun_at, touched_at, arrived_at, checked_at, width, height, pages, reading, checksum)
     SELECT id::uuid, item::uuid, $3, position, type, 4000000, sha256(id::bytea), 'ready', id, now(), now(),
       now(), now(), width, height, pages, reading::reading_state, sha256(item::bytea)
     FROM (VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a83', $1, 1, 'image/jpeg', 2400, 1800, NULL, NULL),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a84', $1, 2, 'image/jpeg', 2400, 1800, NULL, NULL),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a85', $2, 1, 'application/pdf', 1700, 2400, 120, 'done')
     ) AS file (id, item, position, type, width, height, pages, reading)`,
    ...[photo, book, MEMBER],
  );
  await run(
    `INSERT INTO archive_page (file_id, number, width, height)
     SELECT '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a85', number, 1700, 2400 FROM generate_series(1, 120) AS number`,
  );
  await run(
    `INSERT INTO archive_text (file_id, page, body, hides_number, words)
     VALUES ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a85', 1, E'ПѢСНИ\\nотъ нашия край\\n\\nСъбрани отъ единъ учитель', false,
       ' песни пясни от нашия край събрани един учител ')`,
  );
  await run(
    `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, born_in, died_in,
       x, y)
     VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a86', $1, $2, 'shown', 'Стоян Примеров', 'deceased', $2, 1889, NULL,
         620, 300),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a87', $1, $2, 'shown', 'баба Донка', 'deceased', $2, 1891, 1974,
         420, 310),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a88', $1, $2, 'made', 'Фотограф Примеров', 'deceased', $2, NULL,
         NULL, NULL, NULL)`,
    ...[photo, MEMBER],
  );
}
