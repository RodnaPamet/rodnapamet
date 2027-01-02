import type { Action, LocalAction } from '@rodnapamet/domain';

/** Somebody about whom questions are asked: what would give them away, and the ids of their rows. */
export interface Whose {
  readonly id: string;
  readonly email: string;
  readonly phone: string;
  readonly name: string;
  /** For each table the id of their row in it. */
  readonly rows: Readonly<Record<string, string>>;
  /** Who stands in the captions and texts that they have brought, as long as nobody else may read those. */
  readonly written?: readonly string[];
}

export type Allowed =
  'owner' | Exclude<Action, LocalAction> | 'see_consent' | 'decide_correction' | 'review_item';

/**
 * What a target owes to whom.
 * "shows": whoever may ask gets to see something of the owner.
 * "does": whoever may ask gets it done, and it changes the owner's rows.
 * "nobody": it answers nobody with anything of a member. The words say why.
 */
export type Rule =
  { readonly shows: Allowed } | { readonly does: Allowed } | { readonly nobody: string };

/** What came over the wire: the headers and the body as one text. */
export interface Reply {
  readonly status: number;
  readonly text: string;
}

export interface Asked {
  readonly about: Whose;
  /** Which kind of viewer asked. */
  readonly who: string;
  readonly may: boolean;
  readonly question: string;
  readonly reply: Reply;
  /** The same question about somebody who was never here, if it is about anybody. */
  readonly aboutNobody?: { readonly question: string; readonly reply: Reply } | undefined;
  /** Rows of the owner that are different or new after the question. */
  readonly changed: readonly string[];
}

export interface Target {
  readonly name: string;
  readonly rule: Rule;
  /** Tables in which anybody may leave or change a row about the owner, and why that is right. */
  readonly leaves?: { readonly rowsIn: readonly string[]; readonly because: string } | undefined;
  /** A status that otherwise means that the question was asked wrongly. */
  readonly refusedWith?: number | undefined;
  /** Why it is no secret that somebody has an id like the one in the question. */
  readonly knownBy?: string | undefined;
}

/** Answers that say nothing about who may see what: the question itself was at fault, or the server. */
const ASKED_WRONGLY = new Set([400, 405, 413, 415, 428, 429]);

const isFine = ({ status }: Reply) => status >= 200 && status < 400;

/** A telephone number is also recognised without its country and with spaces. */
const digitsOf = (phone: string) => phone.slice(-9);

/** What may not be read by others. The longest first, because the name and the address hold the id. */
export function needlesOf({ id, email, phone, name, rows }: Whose): readonly string[] {
  const needles = [name, email, id, id.replaceAll('-', ''), digitsOf(phone)];
  return [...needles, ...Object.values(rows)]
    .filter((needle, at, all) => all.indexOf(needle) === at)
    .toSorted((one, other) => other.length - one.length);
}

/** The needles in an answer. What the viewer typed is not news to them, so it does not count. */
export function seenIn(text: string, needles: readonly string[], question: string): string[] {
  let rest = text.replaceAll(/(?<=\d)[ ()-](?=\d)/gu, ''); // "088 123" and "088-123" are "088123".
  const squeezed = (needle: string) => needle.replaceAll(/(?<=\d)[ ()-](?=\d)/gu, '');
  const seen: string[] = [];
  for (const needle of needles) {
    for (const form of new Set([needle, encodeURIComponent(needle)])) {
      if (!rest.includes(squeezed(form))) continue;
      rest = rest.replaceAll(squeezed(form), '');
      if (!question.includes(needle)) seen.push(needle);
    }
  }
  return [...new Set(seen)];
}

/** An answer without what differs from one time to the next: times, ids, secrets, codes and the length. */
const shapeOf = ({ status, text }: Reply, question: string) => {
  const typed = [...question.matchAll(/"((?:[^"\\]|\\.){6,})"/gu)].map(([, word]) => word ?? '');
  return `${String(status)} ${typed
    .toSorted((one, other) => other.length - one.length)
    .reduce((rest, word) => rest.replaceAll(word, '#'), text)
    .replaceAll(/^(?:date|content-length|etag|server-timing|x-request-id):.*$/gmu, '')
    .replaceAll(/[\w+/.:=-]{16,}/gu, '#')
    // The code for a slip: every consent gets a new one.
    .replaceAll(/\b\d{12}\b/gu, '#')
    // "25 декември 2026 г. в 23:59" and "1 January 2027 at 10:00".
    .replaceAll(/\d+ \p{L}+ \d{4}|\d+:\d{2}/gu, '#')}`;
};

const differences = (one: string, other: string) => {
  const lines = other.split('\n');
  const at = one.split('\n').findIndex((line, place) => line !== lines[place]);
  return one === other ? [] : [`${one.split('\n')[at] ?? ''} and not ${lines[at] ?? ''}`];
};

/** What is wrong with the answers of one target, each in a sentence. Nothing, if all is well. */
export function problemsOf(target: Target, asked: readonly Asked[]): string[] {
  const { rule, refusedWith, knownBy } = target;
  const problems = asked.flatMap(({ about, who, may, question, reply, aboutNobody, changed }) => {
    // What the owner has written proves only a leak. That an answer is about them, their own name has to prove.
    const needles = [...(may ? [] : (about.written ?? [])), ...needlesOf(about)];
    const seen = seenIn(reply.text, needles, question);
    const said = (words: string) => `${target.name}, asked by ${who}: ${words}`;
    const { status } = reply;
    if (status !== refusedWith && (status >= 500 || ASKED_WRONGLY.has(status))) {
      return [said(`the answer ${String(status)} proves nothing`)];
    }
    if (may) {
      if (!isFine(reply)) return [said(`refused with ${String(status)}, though they may`)];
      if ('shows' in rule && seen.length === 0) return [said('shows nothing of what was planted')];
      if ('does' in rule && changed.length === 0) return [said('changes nothing')];
      return [];
    }
    return [
      ...seen.map((needle) => said(`shows "${needle}"`)),
      ...changed.map((row) => said(`changes ${row}`)),
      ...(aboutNobody && knownBy === undefined
        ? differences(shapeOf(reply, question), shapeOf(aboutNobody.reply, aboutNobody.question))
        : []
      ).map((line) => said(`answers differently about somebody who was never here: ${line}`)),
    ];
  });
  if (!('nobody' in rule) && !asked.some(({ may }) => may)) {
    problems.push(`${target.name}: nobody who may was asked`);
  }
  if (!asked.some(({ may }) => !may)) problems.push(`${target.name}: no outsider was asked`);
  return problems;
}

/** What is different from before in the rows of the owner, but not in the tables that may change. */
export function changesIn(
  before: readonly string[],
  after: readonly string[],
  { leaves }: Pick<Target, 'leaves'>,
): string[] {
  const isExpected = (row: string) => leaves?.rowsIn.includes(row.split(' ', 1)[0] ?? '') ?? false;
  const only = (these: readonly string[], those: readonly string[]) =>
    these.filter((row) => !those.includes(row) && !isExpected(row));
  return [...only(before, after), ...only(after, before)];
}

/** Every target needs a fixture, and every fixture a target. */
export function unmatched(targets: readonly string[], fixtures: readonly string[]): string[] {
  return [
    ...targets.filter((name) => !fixtures.includes(name)).map((name) => `${name} has no fixture`),
    ...fixtures
      .filter((name) => !targets.includes(name))
      .map((name) => `there is a fixture for ${name}, but no such target`),
  ];
}
