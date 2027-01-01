import { emit, type Database } from '@rodnapamet/db';
import { dayInBulgaria, REQUEST_LINK_DAYS, requestNumber } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { dayIn } from '../accounts/day.ts';
import { requestToken } from '../accounts/tokens.ts';
import type { Clock } from '../clock.ts';
import { fill } from '../fill.ts';
import type { Post } from '../mail.ts';

export interface RequestDesk {
  readonly database: Pick<Database, 'withSystem'>;
  readonly post: Post;
  readonly clock: Clock;
  /** The mailbox that the team reads. */
  readonly teamMailbox: string;
  readonly linkSecret: string;
  readonly siteUrl: string;
}

const LETTERS = { bg: bg.request, en: en.request };
/** The team reads Bulgarian. */
const TEAM = bg.request.team;
/** The page of the site to which the first letter leads. */
export const REQUEST_PAGES = { bg: '/potvardi-iskane', en: '/en/confirm-request' };

const DAY = 86_400_000;
/** So many letters about new requests an address gets in a day. Others can write in its name. */
export const MOST_LETTERS = 5;
/** From then on the team hears every day that the time for an answer runs out. */
const REMINDER_DAYS = 10;
const MOST_IN_REMINDER = 100;

/** The law wants whoever asked to get some of the letters, so the team has to know if they cannot. */
const MUST_ARRIVE = { confirm: false, received: false, extended: true, done: true, refused: true };

type Asked = NonNullable<Awaited<ReturnType<typeof confirmed>>>;

/**
 * Asks whether the address belongs to whoever has asked. It may be somebody else's, so the letter repeats
 * nothing of the request.
 */
export async function askToConfirm(id: string, desk: RequestDesk): Promise<void> {
  const { database, linkSecret, siteUrl } = desk;
  const asked = await database.withSystem('Read who asks about personal data', async (tx) => {
    const found = await tx.dataRequest.findUnique({ where: { id, confirmedAt: null } });
    if (!found) return undefined;
    const { email, createdAt } = found;
    const since = new Date(createdAt.getTime() - DAY);
    const earlier = await tx.dataRequest.count({
      where: { id: { not: id }, email, createdAt: { gt: since, lte: createdAt } },
    });
    return earlier < MOST_LETTERS ? found : undefined;
  });
  if (!asked) return;
  const link = `${siteUrl}${REQUEST_PAGES[asked.language]}#${requestToken(linkSecret, asked)}`;
  await write(desk, asked, 'confirm', { link, days: String(REQUEST_LINK_DAYS) });
}

/** Puts a request into the mailbox of the team. */
export async function handOverRequest(id: string, desk: RequestDesk): Promise<void> {
  const { database, post, clock, teamMailbox } = desk;
  const asked = await confirmed(id, desk);
  if (!asked || asked.handedOverAt) return;

  const { name, email, details, language } = asked;
  const result = await post.send({
    id: `${id}.team`,
    to: teamMailbox,
    replyTo: email,
    subject: fill(TEAM.subject, { number: requestNumber(id) }),
    text: fill(TEAM.text, {
      number: requestNumber(id),
      day: dayIn('bg', asked.answerBy),
      name,
      email,
      language: TEAM.languages[language],
      subject: fill(TEAM.subjects[asked.subject], { person: asked.personName ?? '' }),
      wish: TEAM.wishes[asked.wish],
      details,
    }),
  });
  if (result === 'refused') throw new Error('The mailbox of the team does not exist.');

  await database.withSystem('Note that the team has a request about personal data', async (tx) => {
    const { count } = await tx.dataRequest.updateMany({
      where: { id, handedOverAt: null },
      data: { handedOverAt: clock.now() },
    });
    if (count > 0) await emit(tx, { name: 'data_request.handed_over', about: id });
  });
}

/** Tells whoever asked that the team has it, by when they get an answer, and what we never ask for. */
export async function acknowledgeRequest(id: string, desk: RequestDesk): Promise<void> {
  const asked = await confirmed(id, desk);
  if (asked) await write(desk, asked, 'received', { day: dayIn(asked.language, asked.answerBy) });
}

/** Tells whoever asked that we need more time, and why. */
export async function tellOfMoreTime(id: string, desk: RequestDesk): Promise<void> {
  const asked = await confirmed(id, desk);
  if (!asked?.extendedBecause) return;
  await write(desk, asked, 'extended', {
    day: dayIn(asked.language, asked.answerBy),
    because: asked.extendedBecause,
  });
}

/** Brings whoever asked the answer of the team. */
export async function bringAnswer(id: string, desk: RequestDesk): Promise<void> {
  const asked = await confirmed(id, desk);
  if (!asked?.outcome || asked.answer === null) return;
  await write(desk, asked, asked.outcome, { answer: asked.answer });
}

/** Once a day the team hears which requests have to be answered in the next days, or are late already. */
export async function remindOfRequests(desk: RequestDesk): Promise<void> {
  const { database, post, clock, teamMailbox } = desk;
  const now = clock.now();
  const today = new Date(dayInBulgaria(now));
  const due = await database.withSystem('Look which requests wait for an answer', (tx) =>
    tx.dataRequest.findMany({
      where: {
        closedAt: null,
        answerBy: { lte: new Date(today.getTime() + REMINDER_DAYS * DAY) },
        OR: [{ remindedOn: null }, { remindedOn: { lt: today } }],
      },
      orderBy: [{ answerBy: 'asc' }, { id: 'asc' }],
      take: MOST_IN_REMINDER,
      select: { id: true, answerBy: true },
    }),
  );
  const [first] = due;
  if (!first) return;

  const lines = due.flatMap(({ id, answerBy }) =>
    answerBy
      ? fill(answerBy < today ? TEAM.due.late : TEAM.due.soon, {
          number: requestNumber(id),
          day: dayIn('bg', answerBy),
        })
      : [],
  );
  const result = await post.send({
    id: `${first.id}.due.${dayInBulgaria(now)}`,
    to: teamMailbox,
    subject: TEAM.due.title,
    text: fill(TEAM.due.text, { requests: lines.join('\n') }),
  });
  if (result === 'refused') throw new Error('The mailbox of the team does not exist.');
  await database.withSystem('Note that the team was reminded', (tx) =>
    tx.dataRequest.updateMany({
      where: { id: { in: due.map(({ id }) => id) } },
      data: { remindedOn: today },
    }),
  );
}

/** A request whose address is right. Every such one has a last day for its answer. */
async function confirmed(id: string, { database }: RequestDesk) {
  const asked = await database.withSystem('Read a request about personal data', (tx) =>
    tx.dataRequest.findUnique({ where: { id } }),
  );
  return asked?.answerBy ? { ...asked, answerBy: asked.answerBy } : undefined;
}

/** Writes to whoever asked, once about each thing. */
async function write(
  { database, post, teamMailbox }: RequestDesk,
  { id, email, language, letters }: Pick<Asked, 'id' | 'email' | 'language' | 'letters'>,
  kind: keyof typeof MUST_ARRIVE,
  words: Readonly<Record<string, string>>,
): Promise<void> {
  if (letters.includes(kind)) return;
  const { subject, text } = LETTERS[language][kind];
  const all = { ...words, number: requestNumber(id) };
  const result = await post.send({
    id: `${id}.${kind}`,
    to: email,
    replyTo: teamMailbox,
    subject: fill(subject, all),
    text: fill(text, all),
  });
  if (result === 'refused' && MUST_ARRIVE[kind]) {
    throw new Error('Whoever asked about personal data has no mailbox any more.');
  }
  await database.withSystem('Note which letter about a request is written', (tx) =>
    tx.dataRequest.updateMany({ where: { id }, data: { letters: { push: kind } } }),
  );
}
