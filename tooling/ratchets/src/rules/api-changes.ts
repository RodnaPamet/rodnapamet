import type { Finding, Rule } from '../rule.ts';

/** Written by "pnpm openapi" from the contracts; a test keeps the two equal. */
const FILE = 'packages/contracts/openapi.json';

type Json = Readonly<Record<string, unknown>>;

/**
 * People keep an old app on their phone for years, so a new server must still understand its
 * questions, and answer in a way that it understands.
 */
export const apiChanges: Rule = {
  id: 'R20',
  title: 'Changes to the API keep installed apps working',
  measure(repository, readBefore) {
    if (!repository.files.includes(FILE)) return { inspected: 0, findings: [] };
    const now = operationsOf(repository.read(FILE));
    const before = operationsOf(readBefore(FILE) ?? '{}');
    const problems = [...before].flatMap(([name, old]) => {
      const current = now.get(name);
      return current ? compare(old, current).map((text) => `${name}: ${text}`) : [`${name}: gone`];
    });
    return {
      inspected: now.size,
      findings: problems.map((excerpt): Finding => ({ file: FILE, line: 1, excerpt })),
    };
  },
};

function operationsOf(json: string): Map<string, Json> {
  const { paths } = JSON.parse(json) as { paths?: Record<string, Record<string, Json>> };
  return new Map(
    Object.entries(paths ?? {}).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, operation]): [string, Json] => [
        `${method.toUpperCase()} ${path}`,
        operation,
      ]),
    ),
  );
}

function compare(before: Json, now: Json): string[] {
  const [old, current] = [questionOf(before), questionOf(now)];
  const statuses = Object.keys(before['responses'] as Json);
  return [
    // Every question that was right must still be right.
    ...misfits(current, old, 'question', true),
    // Every answer that is given now must be one that was expected.
    ...statuses.flatMap((status) => {
      const [answer, expected] = [answerOf(now, status), answerOf(before, status)];
      if (!answer) return [`answer ${status}: gone`];
      if (expected && expected.type !== answer.type)
        return [`answer ${status}: is ${answer.type} instead of ${expected.type}`];
      return misfits(expected?.schema ?? {}, answer.schema, `answer ${status}`, false);
    }),
  ];
}

const dig = (value: unknown, ...keys: string[]): unknown =>
  keys.reduce((inner, key) => (inner as Json | undefined)?.[key], value);

/** What an answer holds, and how it is written. Each answer of ours is written in one way. */
function answerOf(operation: Json, status: string) {
  const content = dig(operation, 'responses', status, 'content') as
    Record<string, Json> | undefined;
  const [written] = Object.entries(content ?? {});
  return written && { type: written[0], schema: written[1]['schema'] as Json };
}

/** Address, query and body as one object, so that they are compared in the same way. */
function questionOf(operation: Json): Json {
  const parameters = (operation['parameters'] ?? []) as {
    name: string;
    required: boolean;
    schema: Json;
  }[];
  const body = dig(operation, 'requestBody', 'content', 'application/json', 'schema');
  const named = parameters.map(({ name, schema }): [string, unknown] => [name, schema]);
  const required = parameters.filter((one) => one.required).map(({ name }) => name);
  return {
    type: 'object',
    properties: Object.fromEntries(body ? [...named, ['body', body]] : named),
    required: body ? [...required, 'body'] : required,
  };
}

/** Limits: whether a larger number lets less through. */
const LIMITS: Record<string, boolean> = {
  minimum: true,
  exclusiveMinimum: true,
  minLength: true,
  minItems: true,
  maximum: false,
  exclusiveMaximum: false,
  maxLength: false,
  maxItems: false,
};
const COMPARED = new Set(['type', 'enum', 'const', 'anyOf', 'properties', 'required', 'items']);
const WITHOUT_EFFECT = new Set([
  'title',
  'description',
  'examples',
  'default',
  'additionalProperties',
]);

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Where a value that fits "narrow" would not fit "wide". What this function does not know must be
 * equal on both sides, so that it reports too much rather than too little.
 */
function misfits(wide: Json, narrow: Json, at: string, isQuestion: boolean): string[] {
  if (same(wide, narrow)) return [];
  const narrowChoices = choicesOf(narrow);
  if (narrowChoices) return narrowChoices.flatMap((one) => misfits(wide, one, at, isQuestion));
  const wideChoices = choicesOf(wide);
  if (wideChoices) {
    const fits = wideChoices.some((one) => misfits(one, narrow, at, isQuestion).length === 0);
    return fits ? [] : [`${at}: a choice is gone or new`];
  }
  return [
    ...typesOf(narrow)
      .filter((type) => !allows(wide, type))
      .map((type) => `${at}: ${type} does not fit`),
    ...valuesMissing(wide, narrow).map((value) => `${at}: ${value} does not fit`),
    ...keywordsBroken(wide, narrow).map((keyword) => `${at}: ${keyword} has changed`),
    ...propertyMisfits(wide, narrow, at, isQuestion),
    ...(wide['items'] && narrow['items']
      ? misfits(wide['items'] as Json, narrow['items'] as Json, `${at}[]`, isQuestion)
      : []),
  ];
}

/**
 * A value must fit one choice of "oneOf" and no other. So these count as choices only when a
 * constant tells them apart; otherwise a new one could take in what belonged to another.
 */
function choicesOf(schema: Json): Json[] | undefined {
  const one = schema['oneOf'] as Json[] | undefined;
  return one && areApart(one) ? one : (schema['anyOf'] as Json[] | undefined);
}

function areApart(choices: readonly Json[]): boolean {
  const constant = (choice: Json, name: string) =>
    (choice['properties'] as Record<string, Json> | undefined)?.[name]?.['const'];
  const wanted = (choices[0]?.['required'] ?? []) as string[];
  return wanted.some((name) => {
    const values = choices
      .filter((choice) => ((choice['required'] ?? []) as string[]).includes(name))
      .map((choice) => constant(choice, name))
      .filter((value) => value !== undefined);
    return new Set(values).size === choices.length;
  });
}

function typesOf(schema: Json): string[] {
  const type = schema['type'] as string | string[] | undefined;
  return type === undefined ? ['anything'] : [type].flat();
}

function allows(wide: Json, type: string): boolean {
  if (wide['type'] === undefined) return true;
  const types = typesOf(wide);
  return types.includes(type) || (type === 'integer' && types.includes('number'));
}

function valuesMissing(wide: Json, narrow: Json): string[] {
  const values = (schema: Json) =>
    'const' in schema ? [schema['const']] : (schema['enum'] as unknown[] | undefined);
  const allowed = values(wide);
  if (!allowed) return [];
  return (values(narrow) ?? ['any other value'])
    .filter((value) => !allowed.includes(value))
    .map((value) => JSON.stringify(value));
}

function keywordsBroken(wide: Json, narrow: Json): string[] {
  return Object.keys(wide).filter((keyword) => {
    if (COMPARED.has(keyword) || WITHOUT_EFFECT.has(keyword)) return false;
    const [limit, given] = [wide[keyword], narrow[keyword]];
    const lessIfLarger = LIMITS[keyword];
    if (lessIfLarger === undefined) return !same(limit, given);
    if (given === undefined) return true;
    return lessIfLarger ? Number(given) < Number(limit) : Number(given) > Number(limit);
  });
}

function propertyMisfits(wide: Json, narrow: Json, at: string, isQuestion: boolean): string[] {
  const properties = (schema: Json) => (schema['properties'] ?? {}) as Record<string, Json>;
  const required = (schema: Json) => (schema['required'] ?? []) as string[];
  const [wanted, given] = [properties(wide), properties(narrow)];
  const certain = new Set(required(narrow));
  return [
    ...required(wide)
      .filter((name) => !certain.has(name))
      .map((name) => `${at}.${name}: ${isQuestion ? 'is now required' : 'may now be missing'}`),
    ...Object.entries(given).flatMap(([name, schema]) => {
      const other = wanted[name];
      if (other) return misfits(other, schema, `${at}.${name}`, isQuestion);
      return isQuestion ? [`${at}.${name}: is no longer read`] : [];
    }),
  ];
}
