import type { Day } from '../src/access/age.ts';
import type { Evidence } from '../src/visibility/living.ts';
import type { LifeEvent, LifeEventKind, Period, Person, Tree } from '../src/visibility/person.ts';

/** The members of the tests. Ana writes unless a test says otherwise. */
export const ANA = 'member-ana';
export const BORIS = 'member-boris';

export const TODAY = '2026-12-22';

/** Somebody about whom only a name is known. */
export const somebody = (known: Partial<Person> = {}): Person => ({
  id: 'somebody',
  name: { given: 'Рада', family: 'Примерова' },
  otherNames: [],
  events: [],
  ...known,
});

export const event = (kind: LifeEventKind, known: Partial<LifeEvent> = {}): LifeEvent => ({
  kind,
  sources: [],
  confirmedBy: [],
  enteredBy: ANA,
  ...known,
});

export const on = (day: Day): Period => ({ earliest: day, latest: day });

export const born = (when: Period): LifeEvent => event('birth', { when });

export const NOTHING: Evidence = { doubts: [], childrenBornBy: [] };

export const tree = (known: Partial<Tree>): Tree => ({
  people: [],
  parents: [],
  partnerships: [],
  doubts: new Map(),
  members: new Set([ANA, BORIS]),
  isShared: true,
  ...known,
});
