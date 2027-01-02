import { spawn } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import type { Standing } from '@rodnapamet/domain';
import { fromElsewhere, sealedApp, SERVER_SETTINGS } from '@rodnapamet/core/testing';
import type { TestDatabase } from '@rodnapamet/db/testing';
import {
  emailOf,
  nameOf,
  phoneOf,
  plantEverywhere,
  plantSettlements,
} from '@rodnapamet/db/testing/planters';
import { onTestFinished } from 'vitest';
import type { Whose } from './crawler.ts';

const SERVER = fileURLToPath(new URL('../../.next/standalone/apps/web/server.js', import.meta.url));

/** Starts the site as visitors get it, on this database, until the test is over. */
export async function startSite({ urls }: TestDatabase, port: number): Promise<string> {
  const site = `http://127.0.0.1:${String(port)}`;
  const server = spawn(process.execPath, [SERVER], {
    env: {
      ...SERVER_SETTINGS,
      APP_DATABASE_URL: fromElsewhere(urls.app),
      SYSTEM_DATABASE_URL: fromElsewhere(urls.system),
      HOSTNAME: '0.0.0.0', // As in deploy/Dockerfile. Under 127.0.0.1 a page that is not there never comes.
      PORT: String(port),
    },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const stopped = once(server, 'exit');
  onTestFinished(async () => {
    server.kill('SIGKILL'); // It would first answer what a failed test still asks.
    await stopped;
  });
  for (;;) {
    if (server.exitCode !== null) throw new Error('The site stopped. Was it built?');
    const answer = await fetch(`${site}/api/v1/health`).catch(() => undefined);
    if (answer?.ok) return site;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Whoever asks: a member with an open session, or a visitor. */
export interface Viewer {
  readonly whose: Whose;
  readonly headers: Readonly<Record<string, string>>;
}

/** Our team only counts as such with both steps. */
const HALF_WAY = 'an administrator without the second step';

/** The settlement that our stewards look after. */
export const HOME = '1';

const grownUp = { age: 'grown', suspended: false, roles: [], stewardOf: [] } as const;

/** Everybody who may ask, besides the owner, and what the policy knows of them. */
export const KINDS: Readonly<Record<string, Standing | undefined>> = {
  'a visitor': undefined,
  'a member who has not said how old they are': { ...grownUp, age: 'unknown' },
  'a member under 18': { ...grownUp, age: 'young' },
  'a grown-up member': grownUp,
  'a suspended moderator': { ...grownUp, roles: ['moderator'], suspended: true },
  'a trusted member': { ...grownUp, roles: ['trusted'] },
  'a steward': { ...grownUp, roles: ['steward'], stewardOf: [HOME] },
  'a moderator': { ...grownUp, roles: ['moderator'] },
  'an administrator': { ...grownUp, roles: ['admin'] },
  [HALF_WAY]: grownUp,
};

const GROWN_UP_ON = { unknown: undefined, young: '2100-01-01', grown: '2010-01-01' };

/** Nobody shares an address, or the limits would answer in place of the site. */
let addresses = 0;
const newAddress = () => {
  addresses += 1;
  return [10, addresses >> 16, (addresses >> 8) & 255, addresses & 255].join('.');
};

const person = (id: string): Whose => {
  const member = { kind: 'member', id } as const;
  return { id, email: emailOf(member), phone: phoneOf(member), name: nameOf(member), rows: {} };
};

/** Opens a session, and answers what a browser sends with every question from then on. */
async function enter({ admin }: TestDatabase, id: string, bothSteps: boolean) {
  const token = randomBytes(32).toString('base64url');
  await admin.query(
    `INSERT INTO session (id, member_id, token_hash, kind, device, created_at, last_used_at,
       idle_seconds, expires_at, ends_at, both_steps)
     VALUES ($1, $2, sha256($3::text::bytea), 'web', 'Firefox, Linux', now(), now(),
       86400, now() + interval '1 day', now() + interval '1 week', $4)`,
    [randomUUID(), id, token, bothSteps],
  );
  return { cookie: `session=${token}`, 'x-forwarded-for': newAddress() };
}

/** Somebody new of this kind, so that no question changes who asks the next one. */
export async function viewer(database: TestDatabase, kind: string): Promise<Viewer> {
  const standing = KINDS[kind];
  const whose = person(randomUUID());
  if (!standing) return { whose, headers: { 'x-forwarded-for': newAddress() } };
  const { admin } = database;
  const { id, email, name } = whose;
  await admin.query(`INSERT INTO member (id, email, language) VALUES ($1, $2, 'bg')`, [id, email]);
  await admin.query(
    `INSERT INTO authenticator (member_id, secret, created_at, confirmed_at, last_step)
     VALUES ($1, 'sealed', now() - interval '2 days', now() - interval '2 days', 1)`,
    [id],
  );
  const grownUpOn = GROWN_UP_ON[standing.age];
  if (grownUpOn !== undefined) {
    await admin.query('INSERT INTO profile (member_id, name, grown_up_on) VALUES ($1, $2, $3)', [
      id,
      name,
      grownUpOn,
    ]);
  }
  await plantSettlements(database, HOME);
  for (const role of kind === HALF_WAY ? ['admin'] : standing.roles) {
    await admin.query(
      `INSERT INTO role_grant (id, member_id, role, settlement, granted_at)
       VALUES ($1, $2, $3, $4, now() - interval '1 day')`,
      [randomUUID(), id, role, role === 'steward' ? HOME : null],
    );
  }
  if (standing.suspended) await admin.query(SUSPENDED, [randomUUID(), id]);
  return { whose, headers: await enter(database, id, kind !== HALF_WAY) };
}

const SUSPENDED = `INSERT INTO suspension (id, member_id, ground, cause, explanation, began_at, began_by)
  VALUES ($1, $2, 'rules', 'team', 'What this member did, in a sentence.', now(), gen_random_uuid())`;

/** What is planted stands in the way of some questions: a grown-up member without a suspension. */
const ORDINARY = [
  `UPDATE profile SET grown_up_on = '2010-01-01' WHERE member_id = $1`,
  'UPDATE suspension SET ended_at = now(), ended_by = began_by WHERE member_id = $1',
  `DELETE FROM consent_withdrawal
   WHERE consent_id IN (SELECT id FROM consent WHERE member_id = $1)`,
];

/** Fits no password, and takes no time to find that out. */
const HASH_OF_NOTHING = `$argon2id$v=19$m=8,t=1,p=1$${'A'.repeat(22)}$${'A'.repeat(43)}`;

/** The planted ones are only words, and our server would stop at them instead of comparing. */
const WITH_HASH = [
  'UPDATE password SET hash = $2 WHERE member_id = $1',
  'UPDATE recovery_code SET hash = $2 WHERE member_id = $1',
];
const WITH_APP = 'UPDATE authenticator SET secret = $2 WHERE member_id = $1';

/** In each place where people are written down stands somebody else, so that a leak says where it comes from. */
export const PEOPLE = {
  title: 'Велизара Озаглавена',
  description: 'Деспина Описана',
  source: 'Мария Дарителка',
  read: 'Стамена Прочетена',
  said: 'Кръстина Изговорена',
  named: 'Гергана Спомената',
  recognised: 'Руска Разпозната',
  chapter: 'Тодорка Записана',
};
/** What is said in a recording comes with the recording: `HEARD` in fixtures.ts. */
const WRITE_DOWN: readonly (readonly [statement: string, ...names: string[]])[] = [
  [
    'UPDATE archive_item SET title = $2, description = $3, source = $4 WHERE member_id = $1',
    ...[PEOPLE.title, PEOPLE.description, PEOPLE.source],
  ],
  [
    `UPDATE archive_text SET body = $2 FROM archive_file
     WHERE archive_file.id = archive_text.file_id AND archive_file.member_id = $1`,
    PEOPLE.read,
  ],
  [
    `UPDATE text_version SET body = $2 FROM archive_file
     WHERE archive_file.id = text_version.file_id AND archive_file.member_id = $1`,
    PEOPLE.read,
  ],
  ['UPDATE person_mention SET name = $2 WHERE member_id = $1', PEOPLE.named],
  ['UPDATE recognition SET name = $2 WHERE member_id = $1', PEOPLE.recognised],
  ['UPDATE recording_chapter SET title = $2 WHERE member_id = $1', PEOPLE.chapter],
];

/** Whom nobody else may find, now that the item of this member is in this state. */
export async function hiddenPeople({ admin }: TestDatabase, id: string): Promise<string[]> {
  const { rows } = await admin.query<{ state: string }>(
    'SELECT state FROM archive_item WHERE member_id = $1',
    [id],
  );
  // Who was recognised stays unsaid until somebody has decided about it, also below a picture for everybody.
  return rows.some(({ state }) => state === 'published')
    ? [PEOPLE.recognised]
    : Object.values(PEOPLE);
}

/** A member with a row in every table. */
export async function owner(database: TestDatabase): Promise<Viewer> {
  const { id } = person(randomUUID());
  await plantEverywhere(database, { kind: 'member', id });
  const { admin } = database;
  for (const ordinary of ORDINARY) await admin.query(ordinary, [id]);
  for (const secret of WITH_HASH) await admin.query(secret, [id, HASH_OF_NOTHING]);
  await admin.query(WITH_APP, [id, sealedApp(id, SERVER_SETTINGS.SECOND_STEP_KEYS)]);
  for (const [statement, ...names] of WRITE_DOWN) await admin.query(statement, [id, ...names]);
  const headers = await enter(database, id, true);
  const rows = Object.fromEntries(
    (await rowsAbout(database, person(id))).flatMap(({ table, row }) =>
      typeof row['id'] === 'string' && row['id'] !== id ? [[table, row['id']]] : [],
    ),
  );
  return { whose: { ...person(id), rows, written: Object.values(PEOPLE) }, headers };
}

/** Somebody of whom the site has never heard, with ids like those of the owner. */
export const stranger = ({ rows }: Whose): Whose => ({
  ...person(randomUUID()),
  rows: Object.fromEntries(Object.keys(rows).map((table) => [table, randomUUID()])),
});

/** These say that something was asked or sent. They hold nothing that anybody can read on the site. */
const NOT_ABOUT_THEM = ['audit_log', 'idempotency_key', 'outbox', 'rate_limit'];

/** Empties every table, so that a list holds nobody from the question before. */
export async function empty({ admin }: TestDatabase): Promise<void> {
  // The tables that refuse to be emptied do so with a trigger, and this connection has none.
  await admin.query('SET session_replication_role = replica');
  const { rows } = await admin.query<{ all: string }>(
    `SELECT string_agg(quote_ident(tablename), ', ') AS "all" FROM pg_tables
     WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`,
  );
  await admin.query(`TRUNCATE ${rows[0]?.all ?? ''}`);
}

interface Row {
  readonly table: string;
  readonly row: Readonly<Record<string, unknown>>;
}

/** Every row of the whole database in which something of this member stands. */
export async function rowsAbout({ admin }: TestDatabase, whose: Whose): Promise<readonly Row[]> {
  const { rows: tables } = await admin.query<{ name: string }>(
    `SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`,
  );
  const every = tables
    .filter(({ name }) => !NOT_ABOUT_THEM.includes(name))
    .map(({ name }) => `SELECT '${name}' AS "table", to_jsonb(t) AS "row" FROM "${name}" t`)
    .join(' UNION ALL ');
  const { rows } = await admin.query<Row>(
    `SELECT * FROM (${every}) AS everything WHERE "row"::text ILIKE ANY ($1)`,
    [[whose.id, whose.email, whose.phone, whose.name].map((word) => `%${word}%`)],
  );
  return rows;
}

/** The same as text, to compare it with a later time. */
export const snapshot = async (database: TestDatabase, whose: Whose) =>
  (await rowsAbout(database, whose)).map(({ table, row }) => `${table} ${JSON.stringify(row)}`);
