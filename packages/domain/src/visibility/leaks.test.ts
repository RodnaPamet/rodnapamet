import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { event, TODAY, on } from '../../tests/people.ts';
import { VISITOR, type Viewer } from '../privacy/viewer.ts';
import { syntheticTree, WRITERS } from '../testing/trees.ts';
import type { Person, Tree } from './person.ts';
import { redactTree, type ShownTree } from './redact.ts';

const seen = (viewer: Viewer, tree: Tree): ShownTree | undefined =>
  redactTree(viewer, tree, { age: 'grown', today: TODAY });

/** All that somebody outside gets, letter by letter. */
const outside = (tree: Tree, viewer: Viewer = VISITOR): string =>
  JSON.stringify(seen(viewer, tree) ?? 'not there');

const hiddenIn = (tree: Tree): readonly Person[] => {
  const shown = new Set(seen(VISITOR, tree)?.people.map(({ id }) => id));
  return tree.people.filter(({ id }) => !shown.has(id));
};

/** The tree as it would be if nobody had ever entered these people. */
function without(tree: Tree, people: readonly Person[]): Tree {
  const gone = new Set(people.map(({ id }) => id));
  return {
    ...tree,
    people: tree.people.filter(({ id }) => !gone.has(id)),
    parents: tree.parents.filter(({ child, parent }) => !gone.has(child) && !gone.has(parent)),
    partnerships: tree.partnerships.filter(({ partners }) => !partners.some((id) => gone.has(id))),
    doubts: new Map([...tree.doubts].filter(([id]) => !gone.has(id))),
  };
}

const families = fc.record({
  tree: fc
    .record({ seed: fc.nat(), generations: fc.integer({ min: 5, max: 7 }) })
    .map((options) => syntheticTree(options)),
  /** Which of the people a test looks at. */
  turn: fc.nat(),
});

/** Hundreds of families take a while on a computer that is busy with other checks. */
const PATIENCE = { timeout: 60_000 };

function holds(check: (tree: Tree, turn: number) => void): Promise<void> {
  return fc.assert(
    fc.property(families, ({ tree, turn }) => {
      check(tree, turn);
    }),
    { numRuns: 200 },
  );
}

describe('somebody outside a tree gets the same answer', PATIENCE, () => {
  it.each(['member-of-another-tree', 'member-who-left'])(
    'as a visitor, if they are a %s',
    async (id) => {
      await holds((tree) => {
        expect(outside(tree, { kind: 'member', id })).toBe(outside(tree));
      });
    },
  );

  it('whether or not a living person is in it', async () => {
    await holds((tree, turn) => {
      const hidden = hiddenIn(tree);
      const one = hidden.slice(turn % hidden.length).slice(0, 1);
      expect(one).toHaveLength(1);
      expect(outside(without(tree, one))).toBe(outside(tree));
    });
  });

  it('whether or not any of the living are in it', async () => {
    await holds((tree) => {
      expect(outside(without(tree, hiddenIn(tree)))).toBe(outside(tree));
    });
  });

  it('whatever is written about the living', async () => {
    await holds((tree) => {
      const hidden = new Set(hiddenIn(tree));
      const changed = tree.people.map((person) =>
        hidden.has(person)
          ? {
              ...person,
              name: { given: 'Живко' },
              otherNames: [],
              events: [
                ...person.events,
                event('birth', { when: on('1990-01-01') }),
                event('death'),
              ],
            }
          : person,
      );
      expect(outside({ ...tree, people: changed })).toBe(outside(tree));
    });
  });

  it('when somebody who lives is added to somebody who does not', async () => {
    await holds((tree, turn) => {
      const relative = tree.people[turn % tree.people.length]?.id ?? '';
      const born = event('birth', { when: on('1925-01-01') });
      const child: Person = { id: 'new', name: {}, otherNames: [], events: [born] };
      const added: Tree = {
        ...tree,
        people: [child, ...tree.people],
        parents: [
          { child: 'new', parent: relative, kind: 'biological', enteredBy: WRITERS[0] },
          ...tree.parents,
        ],
        partnerships: [
          { partners: ['new', relative], enteredBy: WRITERS[0] },
          ...tree.partnerships,
        ],
      };
      expect(outside(added)).toBe(outside(tree));
    });
  });
});

describe('what somebody outside a tree gets', PATIENCE, () => {
  /** Says in another way than living.ts what the least is that must be known of somebody who is shown. */
  const lastYear = ({ events }: Person) =>
    Math.max(
      ...events
        .filter(({ kind }) => kind === 'birth')
        .map(({ when }) => (when ? Number(when.latest?.slice(0, 4) ?? Infinity) : -Infinity)),
    );
  const isKnownToHaveDied = (person: Person, tree: Tree): boolean => {
    const year = lastYear(person);
    if (year > 0 && year <= 1916) return true;
    const isConfirmed = person.events.some(
      ({ kind, when, settlement, sources, confirmedBy, enteredBy }) =>
        kind === 'death' &&
        when?.latest &&
        settlement &&
        (sources.length > 0 || confirmedBy.some((other) => other !== enteredBy)),
    );
    if (isConfirmed) return true;
    const children = tree.parents.filter(({ parent }) => parent === person.id);
    return tree.people.some(
      (child) => children.some((link) => link.child === child.id) && isKnownToHaveDied(child, tree),
    );
  };

  it('is only about people who have died', async () => {
    let count = 0;
    await holds((tree) => {
      const shown = new Set(seen(VISITOR, tree)?.people.map(({ id }) => id));
      const wrong = tree.people.filter(
        (person) =>
          shown.has(person.id) &&
          (person.account !== undefined ||
            tree.doubts.has(person.id) ||
            !isKnownToHaveDied(person, tree)),
      );
      count += shown.size;
      expect(wrong).toEqual([]);
    });
    // Most of what this file says would also be true if nobody were ever shown.
    expect(count).toBeGreaterThan(200 * 20);
  });

  it('names nobody who is hidden, no member and no source', async () => {
    await holds((tree) => {
      const hidden = new Set(hiddenIn(tree).map(({ id }) => id));
      const answer = seen(VISITOR, tree);
      const named = [
        ...(answer?.parents ?? []).flatMap(({ child, parent }) => [child, parent]),
        ...(answer?.partnerships ?? []).flatMap(({ partners }) => partners),
      ];
      expect(named.filter((id) => hidden.has(id))).toEqual([]);
      expect(JSON.stringify(answer)).not.toMatch(/member-|item-|former|foster|adoptive|unknown/);
    });
  });
});

describe('what a relative gets', PATIENCE, () => {
  it('is about the living only a name, or what they have written themselves', async () => {
    const ana = WRITERS[0];
    await holds((tree) => {
      const people = new Map(tree.people.map((person) => [person.id, person]));
      const answer = seen({ kind: 'member', id: ana }, tree);
      expect(answer?.people).toHaveLength(tree.people.length);
      const wrong = answer?.people.filter(({ id, status, events, otherNames }) => {
        const written = [...(people.get(id)?.events ?? []), ...(people.get(id)?.otherNames ?? [])];
        const own = written.filter(({ enteredBy }) => enteredBy === ana);
        return status === 'living' && events.length + otherNames.length !== own.length;
      });
      expect(wrong).toEqual([]);
    });
  });
});
