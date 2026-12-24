import { describe, expect, it } from 'vitest';
import { ANA, BORIS, born, event, NOTHING, TODAY, on, somebody, tree } from '../../tests/people.ts';
import type { Age } from '../access/age.ts';
import { VISITOR, type Viewer } from '../privacy/viewer.ts';
import type { ParentKind, Person, Tree } from './person.ts';
import { redact, redactTree } from './redact.ts';

const YOU = 'member-you';
const member = (id: string): Viewer => ({ kind: 'member', id });

/** What Ana and Boris have written about somebody. */
const RECORD: Partial<Person> = {
  id: 'rada',
  name: { given: 'Рада', patronymic: 'Иванова', family: 'Примерова' },
  sex: 'female',
  otherNames: [
    { kind: 'nickname', given: 'Радка', enteredBy: ANA },
    { kind: 'birth', family: 'Измислева', enteredBy: BORIS },
    { kind: 'former', given: 'Друга', enteredBy: ANA },
    { kind: 'former', given: 'Трета', enteredBy: BORIS },
  ],
};
const MOVED = event('migration', { when: on('1970-01-01'), enteredBy: BORIS });
const BORN = event('birth', { settlement: 'gabrovo' });

const LIVING = somebody({ ...RECORD, events: [BORN, MOVED] });
const SAID_DECEASED = somebody({ ...RECORD, events: [BORN, MOVED, event('death')] });
const PROVEN = { when: on('2001-05-06'), settlement: 'tryavna', sources: ['item-1'] };
const DECEASED = somebody({ ...RECORD, events: [BORN, MOVED, event('death', PROVEN)] });
const WITH_ACCOUNT = somebody({ ...LIVING, account: YOU });

interface Case {
  readonly viewer: Viewer;
  readonly person: Person;
  readonly isShared?: boolean;
  readonly age?: Age;
}

const look = ({ viewer, person, isShared = true, age = 'grown' }: Case) =>
  redact(viewer, person, {
    members: new Set([ANA, BORIS, YOU]),
    ...{ isShared, evidence: NOTHING, age, today: TODAY },
  });

/** Names and events in few words, to compare them with a table. */
function told(given: Case): string {
  const answer = look(given);
  if (!answer) return 'nothing';
  const { status, isYou, name, otherNames, sex, events } = answer;
  const who = [name.given, name.patronymic, name.family, sex, isYou && 'you'].filter(Boolean);
  const more = [
    ...otherNames.map((other) => `${other.kind} ${other.given ?? other.family}`),
    ...events.map(({ kind }) => kind),
  ];
  return `${status}: ${who.join(' ')}${more.length > 0 ? `; ${more.join(', ')}` : ''}`;
}

const RADA = 'Рада Иванова Примерова female';
const VERA = member('member-vera');

describe('redact', () => {
  /** Written by hand from section 4 of the roadmap, so that it does not repeat the code. */
  it.each<[string, Case, string]>([
    ['a visitor, living', { viewer: VISITOR, person: LIVING }, 'nothing'],
    ['a visitor, said to have died', { viewer: VISITOR, person: SAID_DECEASED }, 'nothing'],
    [
      'a visitor, deceased',
      { viewer: VISITOR, person: DECEASED },
      `deceased: ${RADA}; nickname Радка, birth Измислева, birth, migration, death`,
    ],
    [
      'a visitor, deceased, in a tree that is not shared',
      { viewer: VISITOR, person: DECEASED, isShared: false },
      'nothing',
    ],
    ['a member of another tree, living', { viewer: VERA, person: LIVING }, 'nothing'],
    [
      'a member of another tree, deceased',
      { viewer: VERA, person: DECEASED },
      `deceased: ${RADA}; nickname Радка, birth Измислева, birth, migration, death`,
    ],
    ['a relative, living', { viewer: member(YOU), person: LIVING }, `living: ${RADA}`],
    [
      'whoever wrote a part, living',
      { viewer: member(ANA), person: LIVING },
      `living: ${RADA}; nickname Радка, former Друга, birth`,
    ],
    [
      'a relative, said to have died by one of two writers',
      { viewer: member(YOU), person: SAID_DECEASED },
      `said_deceased: ${RADA}; nickname Радка, former Друга, birth, death`,
    ],
    [
      'whoever says that somebody died learns nothing from it',
      { viewer: member(ANA), person: SAID_DECEASED },
      `said_deceased: ${RADA}; nickname Радка, former Друга, birth, death`,
    ],
    [
      'the other writer',
      { viewer: member(BORIS), person: SAID_DECEASED },
      `said_deceased: ${RADA}; nickname Радка, birth Измислева, former Друга, former Трета, birth, migration, death`,
    ],
    [
      'a relative, deceased, in a tree that is not shared',
      { viewer: member(YOU), person: DECEASED, isShared: false },
      `deceased: ${RADA}; nickname Радка, birth Измислева, former Друга, former Трета, birth, migration, death`,
    ],
    [
      'the person themselves',
      { viewer: member(YOU), person: WITH_ACCOUNT },
      `living: ${RADA} you; nickname Радка, birth Измислева, former Друга, former Трета, birth, migration`,
    ],
    [
      'the person themselves, not yet of age',
      { viewer: member(YOU), person: WITH_ACCOUNT, age: 'young' },
      `living: ${RADA} you; nickname Радка, birth Измислева, birth, migration`,
    ],
    [
      'the person themselves, of an age that we do not know',
      { viewer: member(YOU), person: WITH_ACCOUNT, age: 'unknown' },
      `living: ${RADA} you; nickname Радка, birth Измислева, birth, migration`,
    ],
    [
      'a relative, about somebody with an account',
      { viewer: member(ANA), person: WITH_ACCOUNT },
      `living: ${RADA}; nickname Радка, former Друга, birth`,
    ],
    [
      'a visitor, about somebody with an account',
      { viewer: VISITOR, person: WITH_ACCOUNT },
      'nothing',
    ],
  ])('%s', (_, given, answer) => {
    expect(told(given)).toBe(answer);
  });

  it('closes a record again once there is a doubt about the death', () => {
    const context = { members: new Set([ANA, BORIS]), isShared: true, age: 'grown' } as const;
    const evidence = { ...NOTHING, doubts: ['disputed'] } as const;
    const answer = redact(member(BORIS), DECEASED, { ...context, evidence, today: TODAY });
    expect(answer).toMatchObject({ status: 'living', events: [{ kind: 'migration' }] });
    expect(redact(VISITOR, DECEASED, { ...context, evidence, today: TODAY })).toBeUndefined();
  });

  it('shows a young person the former name they have written themselves', () => {
    const otherNames = [{ kind: 'former', given: 'Друга', enteredBy: YOU } as const];
    const person = somebody({ otherNames, account: YOU });
    expect(look({ viewer: member(YOU), person, age: 'young' })?.otherNames).toEqual([
      { kind: 'former', given: 'Друга' },
    ]);
  });

  it('never tells who wrote something, what confirms it, or whose account it is', () => {
    for (const person of [DECEASED, WITH_ACCOUNT]) {
      const answer = look({ viewer: member(YOU), person });
      expect(JSON.stringify(answer)).not.toMatch(/member-|item-|entered|confirmed|account/);
    }
  });

  it('gives back exactly this', () => {
    expect(look({ viewer: VISITOR, person: DECEASED })).toEqual({
      id: 'rada',
      status: 'deceased',
      name: { given: 'Рада', patronymic: 'Иванова', family: 'Примерова' },
      otherNames: [
        { kind: 'nickname', given: 'Радка' },
        { kind: 'birth', family: 'Измислева' },
      ],
      sex: 'female',
      events: [
        { kind: 'birth', settlement: 'gabrovo' },
        { kind: 'migration', when: on('1970-01-01') },
        { kind: 'death', when: on('2001-05-06'), settlement: 'tryavna' },
      ],
    });
  });

  it('leaves out what nobody knows', () => {
    const person = somebody({ name: {}, events: [born(on('1850-01-01'))] });
    const answer = look({ viewer: VISITOR, person });
    expect(Object.keys(answer ?? {})).toEqual(['id', 'status', 'name', 'otherNames', 'events']);
    expect(answer?.name).toEqual({});
    expect(Object.keys(answer?.events[0] ?? {})).toEqual(['kind', 'when']);
  });
});

describe('redactTree', () => {
  const old = (id: string) => somebody({ id, events: [born(on('1850-01-01'))] });
  const now = (id: string, account?: string) => somebody({ id, ...(account && { account }) });

  const see = (viewer: Viewer, known: Partial<Tree>, age: Age = 'grown') =>
    redactTree(viewer, tree({ members: new Set([ANA, BORIS, YOU]), ...known }), {
      age,
      today: TODAY,
    });

  it('leaves out the living, and every link to them', () => {
    const family: Partial<Tree> = {
      people: [now('child'), old('mother'), old('grandmother'), old('grandfather'), now('father')],
      parents: [
        { child: 'child', parent: 'mother', kind: 'biological', enteredBy: ANA },
        { child: 'mother', parent: 'grandmother', kind: 'biological', enteredBy: ANA },
        { child: 'mother', parent: 'father', kind: 'step', enteredBy: ANA },
      ],
      partnerships: [
        { partners: ['mother', 'father'], enteredBy: ANA },
        { partners: ['father', 'mother'], enteredBy: ANA },
        { partners: ['grandmother', 'grandfather'], enteredBy: ANA },
      ],
    };
    const outside = see(VISITOR, family);
    expect(outside?.people.map(({ id }) => id)).toEqual(['mother', 'grandmother', 'grandfather']);
    expect(outside?.parents).toEqual([{ child: 'mother', parent: 'grandmother', kind: 'parent' }]);
    expect(outside?.partnerships).toEqual([{ partners: ['grandmother', 'grandfather'] }]);

    const inside = see(member(YOU), family);
    expect(inside?.people).toHaveLength(5);
    expect(inside?.parents.map(({ kind }) => kind)).toEqual(['parent', 'parent', 'step']);
    expect(inside?.partnerships).toHaveLength(3);
  });

  it('uses what the relatives tell about somebody', () => {
    const parents = [{ child: 'c', parent: 'm', kind: 'biological', enteredBy: ANA }] as const;
    const people = [now('m'), old('c')];
    expect(see(VISITOR, { people, parents })?.people.map(({ id }) => id)).toEqual(['m', 'c']);
    const doubts = new Map([['m', ['reported_alive']]] as const);
    expect(see(VISITOR, { people, parents, doubts })?.people.map(({ id }) => id)).toEqual(['c']);
  });

  it('is not there for a stranger when there is nobody to show', () => {
    expect(see(VISITOR, { people: [now('child')] })).toBeUndefined();
    expect(see(VERA, { people: [] })).toBeUndefined();
    expect(see(VISITOR, { people: [old('mother')], isShared: false })).toBeUndefined();
    const empty = { people: [], parents: [], partnerships: [] };
    expect(see(member(ANA), { people: [] })).toEqual(empty);
  });

  it.each<[string, Viewer, Age, ParentKind | 'parent']>([
    ['its writer', member(ANA), 'grown', 'adoptive'],
    ['the child, once they are of age', member(YOU), 'grown', 'adoptive'],
    ['the child before that', member(YOU), 'young', 'parent'],
    ['another relative', member(BORIS), 'grown', 'parent'],
  ])('tells of an adoption only to whom it concerns: %s', (_, viewer, age, kind) => {
    const people = [now('child', YOU), now('mother', BORIS)];
    const link = { child: 'child', parent: 'mother', enteredBy: ANA } as const;
    const seen = (written: ParentKind) =>
      see(viewer, { people, parents: [{ ...link, kind: written }] }, age)?.parents[0]?.kind;
    expect(seen('adoptive')).toBe(kind);
    // The same for the others, or the word "parent" would say that there is something.
    expect(seen('biological')).toBe(kind === 'parent' ? 'parent' : 'biological');
    expect(seen('step')).toBe('step');
  });

  it.each<[string, Viewer, boolean]>([
    ['its writer', member(ANA), true],
    ['one of the two', member(YOU), true],
    ['another relative', member(BORIS), false],
  ])('tells since when the living are together only to %s', (_, viewer, isTold) => {
    const when = on('2015-06-07');
    const partnership = { when, enteredBy: ANA };
    const seen = (people: readonly Person[], partners: readonly [string, string]) =>
      see(viewer, { people, partnerships: [{ ...partnership, partners }] })?.partnerships;
    const [one, other] = ['one', 'other'];
    const answer = [{ partners: [one, other], ...(isTold && { when }) }];
    expect(seen([now(one, YOU), now(other)], [one, other])).toEqual(answer);
    expect(seen([now(other), now(one, YOU)], [other, one])).toEqual([
      { partners: [other, one], ...(isTold && { when }) },
    ]);
    expect(seen([now(one, YOU), old(other)], [one, other])).toEqual(answer);
    expect(seen([old(one), old(other)], [one, other])).toEqual([{ partners: [one, other], when }]);
  });
});
