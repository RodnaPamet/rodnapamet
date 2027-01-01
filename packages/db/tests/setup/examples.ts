import { spokenWords } from '@rodnapamet/domain';
import pg from 'pg';
import { LOCAL } from './server.ts';

/** Three items of the archive that everybody may see. The people in them are made up. */
export const EXAMPLES = {
  /** A photograph with something written on its back. */
  photo: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a80',
  /** A book of 120 pages, of which a program has read the first. */
  book: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a81',
  /** Two people who tell of herbs and songs, in two parts, all written down. One of them shows their name, the other does not. */
  talk: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a90',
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
  await plantTalk(run, settlement);
}

/** What is said in the two parts of the recording, as its contributor has written it down. */
const SPOKEN = [
  `0:04 Съгласна съм да ме запишете и да ме чуват.
0:15 Най-важното за здравото семейство е да се храним заедно.
И да не си лягаме скарани.
2:05 От билките най обичам мащерката.
2:40 Баба ми я сушеше на тавана, върху стари вестници.
4:55 Съседът ни беше болен и тя му вареше чай.
5:24 Най-хубавата расте над селото, по каменливото.
6:50 Бере се, докато цъфти, и то преди пладне.
7:30 Никога с корена, за да я има и догодина.`,
  `0:03 Тази песен я пеехме на седенките.
0:18 Мащерка бера, мале ле, мащерка бера за чая.
2:10 Майка ми знаеше и края ѝ, но аз вече не го помня.`,
] as const;
/** In the first part twenty seconds are muted from 5:00, so nobody reads what is said then. */
const READ = [SPOKEN[0].replace(/4:55 .*/u, '4:55 […]'), SPOKEN[1]] as const;

/** A recording for which everybody in it has agreed, and its contributor has muted twenty seconds. */
async function plantTalk(
  run: (sql: string, ...values: readonly string[]) => Promise<unknown>,
  settlement: string,
): Promise<void> {
  const { talk } = EXAMPLES;
  const wave = (speed: number) =>
    `(SELECT string_agg(set_byte('\\x00', 0, (20 + 220 * abs(sin(n * 0.9) * sin(n * ${String(speed)})))::int), ''
        ORDER BY n) FROM generate_series(1, 400) AS n)`;
  await run(
    `INSERT INTO archive_item (id, member_id, kind, state, title, description, dated, date_edtf, earliest,
       latest, holder, rights, language, shows_living, interview, begun_at, changed_at, sent_at, published_at)
     VALUES ($1, $2, 'audio', 'published', 'Билки и песни от село', 'Записано на двора, под асмата.',
       '12 юни 2021', '2021-06-12', '2021-06-12', '2021-06-12', 'contributor', 'own_work', 'bg', true, 'values',
       now(), now(), now(), now())`,
    ...[talk, MEMBER],
  );
  await run(
    `INSERT INTO archive_item_settlement (item_id, member_id, settlement) VALUES ($1, $2, $3)`,
    ...[talk, MEMBER, settlement],
  );
  await run(
    `INSERT INTO archive_file (id, item_id, member_id, position, type, size, fingerprint, state, upload,
       begun_at, touched_at, arrived_at, checked_at, seconds, wave, muted, transcript, checksum)
     VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a91', $1, $2, 1, 'audio/mpeg', 4000000, sha256('first'), 'ready', '1',
         now(), now(), now(), now(), 600, ${wave(0.031)}, '{300,320}', $3, sha256('first')),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a92', $1, $2, 2, 'audio/mpeg', 4000000, sha256('second'), 'ready',
         '2', now(), now(), now(), now(), 245, ${wave(0.047)}, '{}', $4, sha256('second'))`,
    ...[talk, MEMBER, ...SPOKEN],
  );
  await run(
    `INSERT INTO archive_text (file_id, page, body, hides_number, words)
     VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a91', 1, $1, false, $2),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a92', 1, $3, false, $4)`,
    ...READ.flatMap((text) => [text, spokenWords(text, 1, 1)]),
  );
  await run(
    `INSERT INTO recording_chapter (file_id, second, item_id, member_id, question, title)
     VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a91', 0, $1, $2, 1, NULL),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a91', 125, $1, $2, 8, NULL),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a91', 410, $1, $2, NULL, 'Как се бере мащерка'),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a92', 0, $1, $2, NULL, 'Песен от седянката')`,
    ...[talk, MEMBER],
  );
  await run(
    `INSERT INTO consent_slip (id, created_at, code_hash, language)
     SELECT slip, now() - INTERVAL '15 days', sha256(uuid_send(slip)), 'bg'
     FROM unnest('{0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a95,0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a96}'::uuid[]) AS slip`,
  );
  await run(
    `INSERT INTO consent (id, slip_id, purpose, thing_id, text_version, language, way, given_at, taken_by)
     SELECT id::uuid, slip::uuid, purpose::consent_purpose, $1, 1, 'bg', 'spoken', now() - INTERVAL '15 days', $2
     FROM (VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a97', '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a95', 'recording'),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a98', '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a95', 'named'),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a99', '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a96', 'recording')
     ) AS given (id, slip, purpose)`,
    ...[talk, MEMBER],
  );
  await run(
    `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by)
     VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a93', $1, $2, 'speaks', 'Ганка Примерова', 'living', $2),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a94', $1, $2, 'speaks', 'Стоян Тайнев', 'living', $2)`,
    ...[talk, MEMBER],
  );
  await run(
    `INSERT INTO speaker (id, item_id, member_id, position, age, relation, home, shown_as, consent_id, named_id)
     VALUES
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a93', $1, $2, 1, 82, 'grandparent', $3, 'initials',
         '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a97', '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a98'),
       ('0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a94', $1, $2, 2, 79, 'neighbour', $3, 'age',
         '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a99', NULL)`,
    ...[talk, MEMBER, settlement],
  );
}
