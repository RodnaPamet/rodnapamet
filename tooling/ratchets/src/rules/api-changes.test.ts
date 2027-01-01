import { describe, expect, it } from 'vitest';
import { excerpts, measure } from '../../tests/memory.ts';
import { apiChanges } from './api-changes.ts';

const FILE = 'packages/contracts/openapi.json';
type Schema = Record<string, unknown>;

const content = (schema: Schema) => ({ content: { 'application/json': { schema } } });
const object = (properties: Schema, ...required: string[]): Schema => ({
  type: 'object',
  properties,
  required,
});
const api = (operation: Schema, path = '/api/v1/people') =>
  JSON.stringify({ paths: { [path]: { post: operation } } });

const asks = (body: Schema) =>
  api({ requestBody: content(body), responses: { 200: content({ type: 'object' }) } });
const answers = (schema: Schema) => api({ responses: { 200: content(schema) } });

const change = (before: string, now: string) =>
  excerpts(apiChanges, { [FILE]: now }, { [FILE]: before }).map((text) =>
    text.replace('POST /api/v1/people: ', ''),
  );

const TEXT = { type: 'string' };
const NUMBER = { type: 'number' };
/** One of several things to do, which a constant tells apart. */
const does = (act: string, more: Schema = {}) =>
  object({ act: { const: act }, ...more }, 'act', ...Object.keys(more));

describe('R20 changes to the API', () => {
  it('waits until there is an API, and has nothing to say about the first one', () => {
    expect(measure(apiChanges, {}).inspected).toBe(0);
    expect(excerpts(apiChanges, { [FILE]: answers(TEXT) })).toEqual([]);
  });

  it('finds an address that is gone', () => {
    const now = api({ responses: {} }, '/api/v1/kin');
    expect(change(answers(TEXT), now)).toEqual(['gone']);
  });

  it('finds an answer that is gone, or that is now a different kind of success', () => {
    const now = api({ responses: { 201: content(TEXT) } });
    expect(change(answers(TEXT), now)).toEqual(['answer 200: gone']);
  });

  it('compares answers of every media type, and finds one that is written differently now', () => {
    const written = (type: string, schema: Schema) =>
      api({ responses: { 200: { content: { [type]: { schema } } } } });
    const manifest = written('application/ld+json', object({ id: TEXT }, 'id'));
    expect(change(manifest, manifest)).toEqual([]);
    expect(change(manifest, written('application/ld+json', object({ id: TEXT })))).toEqual([
      'answer 200.id: may now be missing',
    ]);
    expect(change(manifest, written('application/json', object({ id: TEXT }, 'id')))).toEqual([
      'answer 200: is application/json instead of application/ld+json',
    ]);
  });

  describe('in a question', () => {
    it.each<[string, Schema, Schema, string[]]>([
      ['a new field', object({}), object({ a: TEXT }), []],
      ['a field that may be left out now', object({ a: TEXT }, 'a'), object({ a: TEXT }), []],
      ['one more choice', { enum: ['a'] }, { enum: ['a', 'b'] }, []],
      ['any text instead of a choice', { type: 'string', enum: ['a'] }, TEXT, []],
      ['one more kind', TEXT, { anyOf: [TEXT, NUMBER] }, []],
      ['one more thing to do', { oneOf: [does('a')] }, { oneOf: [does('a'), does('b')] }, []],
      ['whole numbers, then all', { type: 'integer' }, NUMBER, []],
      ['a wider limit', { ...TEXT, maxLength: 5 }, { ...TEXT, maxLength: 9 }, []],
      ['another description', { ...TEXT, title: 'a' }, { ...TEXT, title: 'b' }, []],
      [
        'a field that is wanted now',
        object({}),
        object({ a: TEXT }, 'a'),
        ['question.body.a: is now required'],
      ],
      [
        'a field that is ignored now',
        object({ a: TEXT }),
        object({}),
        ['question.body.a: is no longer read'],
      ],
      [
        'one choice less',
        { enum: ['a', 'b'] },
        { enum: ['a'] },
        ['question.body: "b" does not fit'],
      ],
      [
        'a choice instead of any text',
        TEXT,
        { ...TEXT, enum: ['a'] },
        ['question.body: "any other value" does not fit'],
      ],
      [
        'one thing less to do',
        { oneOf: [does('a'), does('b')] },
        { oneOf: [does('a')] },
        ['question.body: a choice is gone or new'],
      ],
      [
        'more that is wanted for one thing to do',
        { oneOf: [does('a'), does('b')] },
        { oneOf: [does('a'), does('b', { why: TEXT })] },
        ['question.body: a choice is gone or new'],
      ],
      [
        'choices that may overlap, so that what fitted one could fit two',
        { oneOf: [does('a')] },
        { oneOf: [does('a'), object({ b: TEXT })] },
        ['question.body: oneOf has changed', 'question.body.act: is no longer read'],
      ],
      ['another kind', TEXT, NUMBER, ['question.body: string does not fit']],
      ['a kind less', { type: ['string', 'null'] }, TEXT, ['question.body: null does not fit']],
      ['any kind, then one', {}, TEXT, ['question.body: anything does not fit']],
      ['a new limit', TEXT, { ...TEXT, maxLength: 5 }, ['question.body: maxLength has changed']],
      [
        'a stricter limit',
        { ...TEXT, minLength: 1 },
        { ...TEXT, minLength: 2 },
        ['question.body: minLength has changed'],
      ],
      [
        'something this rule does not know',
        { ...TEXT, pattern: 'a' },
        { ...TEXT, pattern: 'b' },
        ['question.body: pattern has changed'],
      ],
      [
        'a stricter list',
        { type: 'array', items: { enum: [1, 2] } },
        { type: 'array', items: { const: 1 } },
        ['question.body[]: 2 does not fit'],
      ],
    ])('judges %s', (_, before, now, problems) => {
      expect(change(asks(before), asks(now))).toEqual(problems);
    });

    it('looks at the address and at the body as a whole', () => {
      const search = (required: boolean) =>
        api({ parameters: [{ name: 'q', in: 'query', required, schema: TEXT }], responses: {} });
      expect(change(search(false), search(true))).toEqual(['question.q: is now required']);
      expect(change(search(true), search(false))).toEqual([]);
      expect(change(answers(TEXT), asks(TEXT))).toContain('question.body: is now required');
    });
  });

  describe('in an answer', () => {
    it.each<[string, Schema, Schema, string[]]>([
      ['a new field', object({}), object({ a: TEXT }, 'a'), []],
      ['one choice less', { enum: ['a', 'b'] }, { enum: ['a'] }, []],
      ['one kind of two', { anyOf: [TEXT, NUMBER] }, TEXT, []],
      [
        'a field that is gone',
        object({ a: TEXT }, 'a'),
        object({}),
        ['answer 200.a: may now be missing'],
      ],
      ['one more choice', { enum: ['a'] }, { enum: ['a', 'b'] }, ['answer 200: "b" does not fit']],
      [
        'a third kind',
        { anyOf: [TEXT, NUMBER] },
        { anyOf: [TEXT, { type: 'null' }] },
        ['answer 200: a choice is gone or new'],
      ],
      ['one thing less', { oneOf: [does('a'), does('b')] }, { oneOf: [does('b')] }, []],
      [
        'one more thing',
        { oneOf: [does('a')] },
        { oneOf: [does('a'), does('b')] },
        ['answer 200: a choice is gone or new'],
      ],
      [
        'a change deep inside',
        object({ a: object({ b: TEXT }) }),
        object({ a: object({ b: NUMBER }) }),
        ['answer 200.a.b: number does not fit'],
      ],
    ])('judges %s', (_, before, now, problems) => {
      expect(change(answers(before), answers(now))).toEqual(problems);
    });
  });
});
