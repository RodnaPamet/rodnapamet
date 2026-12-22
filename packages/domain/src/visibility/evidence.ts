import type { Day } from '../access/age.ts';
import { bornBy, livingStatus, type Evidence } from './living.ts';
import type { ParentKind, Person, Tree } from './person.ts';

/** A step-parent may be younger than the child, and of the rest we do not know enough. */
const OLDER_THAN_THE_CHILD: readonly ParentKind[] = ['adoptive', 'biological'];

interface Known {
  readonly person: Person;
  readonly parents: Known[];
  readonly childrenBornBy: Day[];
  /** How many children have not been looked at yet. */
  childrenLeft: number;
}

export interface PersonInTree {
  readonly person: Person;
  readonly evidence: Evidence;
}

/**
 * Adds to everybody in a tree what the others in it tell about them. Children come before their parents,
 * so that an old grandchild counts too. Somebody who is their own ancestor never gets a turn, and proves
 * nothing about anybody.
 */
export function withEvidence(tree: Tree, today: Day): readonly PersonInTree[] {
  const known = new Map(tree.people.map((person) => [person.id, nothingAbout(person)]));
  for (const { kind, ...link } of tree.parents) {
    const [child, parent] = [known.get(link.child), known.get(link.parent)];
    if (!child || !parent || !OLDER_THAN_THE_CHILD.includes(kind)) continue;
    child.parents.push(parent);
    parent.childrenLeft += 1;
  }
  const evidenceFor = ({ person, childrenBornBy }: Known): Evidence => ({
    doubts: tree.doubts.get(person.id) ?? [],
    childrenBornBy,
  });
  const turns = [...known.values()].filter(({ childrenLeft }) => childrenLeft === 0);
  for (const one of turns) {
    const evidence = evidenceFor(one);
    const isDeceased = livingStatus(one.person, evidence, today) === 'deceased';
    const day = isDeceased ? bornBy(one.person, evidence) : undefined;
    for (const parent of one.parents) {
      if (day) parent.childrenBornBy.push(day);
      parent.childrenLeft -= 1;
      if (parent.childrenLeft === 0) turns.push(parent);
    }
  }
  return [...known.values()].map((one) => ({ person: one.person, evidence: evidenceFor(one) }));
}

const nothingAbout = (person: Person): Known => ({
  person,
  parents: [],
  childrenBornBy: [],
  childrenLeft: 0,
});
