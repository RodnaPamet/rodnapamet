import { API, solveTask, TASK_ANSWER, type Task } from '@rodnapamet/contracts';
import { testDatabase, type TestDatabase } from '@rodnapamet/db/testing';
import { may, type Standing } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import {
  changesIn,
  problemsOf,
  unmatched,
  type Asked,
  type Reply,
  type Rule,
  type Whose,
} from './crawler.ts';
import { FIXTURES, type Fixture } from './fixtures.ts';
import {
  empty,
  hiddenPeople,
  HOME,
  KINDS,
  owner,
  snapshot,
  startSite,
  stranger,
  viewer,
  type Viewer,
} from './site.ts';

const OWNER = 'the owner';

/** Asks everybody with the same key, because an answer that is kept for one may not reach another. */
const KEY = 'the-crawler-asks-again';

/** Asks as a browser does, and keeps everything that comes back. */
async function askOnce(site: string, { contract, ask }: Fixture, about: Whose, asker: Viewer) {
  const { params = {}, query = {}, body } = ask(about, asker.whose);
  const path = contract.path.replaceAll(/\{(\w+)\}/gu, (_, name: string) => params[name] ?? '');
  const address = `${path}?${new URLSearchParams(query).toString()}`;
  const content = body === undefined ? undefined : JSON.stringify(body);
  const send = async (extra: Readonly<Record<string, string>>): Promise<Reply> => {
    const answer = await fetch(`${site}${address}`, {
      method: contract.method,
      headers: {
        ...asker.headers,
        ...extra,
        ...(content === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: content ?? null,
      redirect: 'manual',
    });
    const words = await answer.text();
    // A visitor may not send a key, and nobody may where an answer holds a secret.
    if ('idempotency-key' in extra && words.includes('"fields":["idempotency-key"]')) {
      return send({});
    }
    if (answer.status === 428 && !(TASK_ANSWER in extra)) {
      const { error } = JSON.parse(words) as { error: { task: Task } };
      return send({ ...extra, [TASK_ANSWER]: await solveTask(error.task) });
    }
    const headers = [...answer.headers].map(([name, value]) => `${name}: ${value}`);
    return { status: answer.status, text: [...headers, '', words].join('\n') };
  };
  return {
    question: `${contract.method} ${address} ${content ?? ''}`,
    reply: await send({ 'idempotency-key': KEY }),
  };
}

function isAllowed(rule: Rule, standing: Standing | undefined): boolean {
  if ('nobody' in rule) return false;
  const allowed = 'shows' in rule ? rule.shows : rule.does;
  if (allowed === 'owner') return false;
  if (allowed === 'see_consent') return may(standing, allowed, null);
  // What is planted is about the settlement of our stewards.
  return allowed === 'decide_correction' || allowed === 'review_item'
    ? may(standing, allowed, HOME)
    : may(standing, allowed);
}

/** Sites with a database of their own, so that several targets can be asked at the same time. */
const PORTS = [3102, 3103, 3104];

interface Place {
  readonly database: TestDatabase;
  readonly site: string;
}

/** Everybody asks this one target, those who may before the others and, if it changes something, after. */
async function crawl({ database, site }: Place, fixture: Fixture): Promise<readonly Asked[]> {
  const { rule, given, taken } = fixture;
  await empty(database);
  const plant = async () => {
    const planted = await owner(database);
    for (const state of given) await database.admin.query(state, [planted.whose.id]);
    const written = await hiddenPeople(database, planted.whose.id);
    return { ...planted, whose: { ...planted.whose, written } };
  };
  const ask = async (planted: Viewer, who: string, isTheirs: boolean): Promise<Asked> => {
    const { whose } = planted;
    // How often somebody may ask is tested elsewhere.
    await database.admin.query('DELETE FROM rate_limit');
    const asker = who === OWNER ? planted : await viewer(database, who);
    for (const state of taken) {
      await database.admin.query(state, [whose.id, asker.whose.id]);
    }
    const before = await snapshot(database, whose);
    const { question, reply } = await askOnce(site, fixture, whose, asker);
    const changed = changesIn(before, await snapshot(database, whose), isTheirs ? {} : fixture);
    const asked = { about: whose, who, may: isTheirs, question, reply, changed };
    if (isTheirs) return asked;
    const aboutNobody = await askOnce(site, fixture, stranger(whose), await viewer(database, who));
    return { ...asked, aboutNobody };
  };

  const kinds = Object.keys(KINDS);
  const outsiders = kinds.filter((kind) => !isAllowed(rule, KINDS[kind]));
  const allowed = 'nobody' in rule ? [] : kinds.filter((kind) => !outsiders.includes(kind));
  if (!('nobody' in rule) && allowed.length === 0) allowed.push(OWNER);

  const all: Asked[] = [];
  let planted = await plant();
  if (!('shows' in rule)) {
    for (const who of outsiders) all.push(await ask(planted, who, false));
  }
  for (const who of allowed) {
    if ('does' in rule) planted = await plant();
    all.push(await ask(planted, who, true));
  }
  if (!('nobody' in rule)) {
    for (const who of outsiders) all.push(await ask(planted, who, false));
  }
  return all;
}

it('answers every address of the API only to whom it may', async () => {
  const targets = API.map(({ method, path }) => `${method} ${path}`);
  const names = FIXTURES.map(({ name }) => name);
  expect(unmatched(targets, names)).toEqual([]);

  const waiting = [...FIXTURES];
  const problems: string[] = [];
  const takeTurns = async (port: number) => {
    const database = await testDatabase({ maxConnections: 10 });
    const site = await startSite(database, port);
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      problems.push(...problemsOf(next, await crawl({ database, site }, next)));
    }
  };
  await Promise.all(PORTS.map(takeTurns));
  expect(problems).toEqual([]);
});
