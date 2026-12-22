import { describe, expect, it } from 'vitest';
import { ANA, born, NOTHING, TODAY, on, somebody, tree } from '../../tests/people.ts';
import { withEvidence } from './evidence.ts';
import { livingStatus } from './living.ts';
import type { ParentKind, ParentLink, Person, Tree } from './person.ts';

const person = (id: string, birth?: string): Person =>
  somebody({ id, events: birth ? [born(on(birth))] : [] });

const link = (child: string, parent: string, kind: ParentKind = 'biological'): ParentLink => ({
  child,
  parent,
  kind,
  enteredBy: ANA,
});

/** The ids of those who count as deceased. */
const deceasedIn = (known: Partial<Tree>): readonly string[] =>
  withEvidence(tree(known), TODAY)
    .filter((one) => livingStatus(one.person, one.evidence, TODAY) === 'deceased')
    .map((one) => one.person.id);

describe('withEvidence', () => {
  it('names everybody in the order of the tree, with their doubts', () => {
    const people = [person('mother'), person('child', '1850-01-01'), person('uncle')];
    const doubts = new Map([['uncle', ['disputed']]] as const);
    expect(
      withEvidence(tree({ people, parents: [link('child', 'mother')], doubts }), TODAY),
    ).toEqual([
      { person: people[0], evidence: { doubts: [], childrenBornBy: ['1850-01-01'] } },
      { person: people[1], evidence: NOTHING },
      { person: people[2], evidence: { doubts: ['disputed'], childrenBornBy: [] } },
    ]);
  });

  it('knows from a child or a grandchild that somebody has died', () => {
    const people = [person('grandmother'), person('mother'), person('child', '1916-01-01')];
    const parents = [link('mother', 'grandmother'), link('child', 'mother', 'adoptive')];
    expect(deceasedIn({ people, parents })).toEqual(['grandmother', 'mother', 'child']);
  });

  it('waits for the last child before it looks at the parents', () => {
    const people = [
      person('grandmother'),
      person('mother'),
      person('one'),
      person('two', '1900-01-01'),
    ];
    const parents = [link('one', 'mother'), link('two', 'mother'), link('mother', 'grandmother')];
    expect(deceasedIn({ people, parents })).toEqual(['grandmother', 'mother', 'two']);
    expect(deceasedIn({ people, parents: parents.toReversed() })).toHaveLength(3);
  });

  it('does not give away a living child who is very old', () => {
    const people = [person('mother'), person('child', '1920-01-01')];
    expect(deceasedIn({ people, parents: [link('child', 'mother')] })).toEqual([]);
  });

  it('does not conclude anything from a child about whom there is a doubt', () => {
    const people = [person('mother'), person('child', '1850-01-01')];
    const doubts = new Map([['child', ['reported_alive']]] as const);
    expect(deceasedIn({ people, parents: [link('child', 'mother')], doubts })).toEqual([]);
  });

  it.each<ParentKind>(['foster', 'step', 'unknown'])(
    'does not conclude the age of a parent of the kind %s',
    (kind) => {
      const people = [person('parent'), person('child', '1850-01-01')];
      expect(deceasedIn({ people, parents: [link('child', 'parent', kind)] })).toEqual(['child']);
    },
  );

  it('survives somebody who is their own ancestor, and a link to nobody', () => {
    const people = [person('one'), person('two'), person('child', '1850-01-01')];
    const circle = [link('one', 'two'), link('two', 'one'), link('child', 'one')];
    expect(deceasedIn({ people, parents: circle })).toEqual(['one', 'child']);
    const nowhere = [link('child', 'nobody'), link('nobody', 'one')];
    expect(deceasedIn({ people, parents: nowhere })).toEqual(['child']);
  });
});
