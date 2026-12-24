import type { Day } from '../access/age.ts';
import type {
  Doubt,
  LifeEvent,
  LifeEventKind,
  OtherName,
  ParentKind,
  Period,
  Person,
  Tree,
} from '../visibility/person.ts';
import { syntheticFamily, type FamilyOptions, type SyntheticPerson } from './families.ts';
import { seededRandom, type Random } from './random.ts';

/** Members who write in every synthetic tree. The last has left it, and what they wrote has stayed. */
export const WRITERS = ['member-ana', 'member-boris', 'member-vera', 'member-who-left'] as const;

const DOUBTS: readonly [Doubt, ...Doubt[]] = [
  'disputed',
  'linked_living',
  'reported_alive',
  'unlikely',
];
const NAME_KINDS = ['baptismal', 'birth', 'former', 'married', 'nickname'] as const;
const OTHER_EVENTS = ['baptism', 'burial', 'migration', 'service'] as const;
const ODD_PARENTS: readonly [ParentKind, ...ParentKind[]] = ['foster', 'step', 'unknown'];

/**
 * Invents a tree as people really fill them in: dates that nobody remembers well, deaths that nothing
 * confirms, relatives who have an account, and mistakes.
 */
export function syntheticTree(options: FamilyOptions): Tree {
  const family = syntheticFamily(options);
  const random = seededRandom(options.seed + 1);
  const people = family.people.map((one) => recordOf(one, random));
  return {
    people,
    parents: family.parents.map(({ child, parent, kind }) => ({
      child,
      parent,
      kind: random.chance(0.1) ? random.pick(ODD_PARENTS) : kind === 'birth' ? 'biological' : kind,
      enteredBy: random.pick(WRITERS),
    })),
    partnerships: family.unions.map(({ wife, husband, from }) => ({
      partners: [wife, husband],
      ...(random.chance(0.7) && { when: { earliest: dayIn(from, random) } }),
      enteredBy: random.pick(WRITERS),
    })),
    doubts: new Map(
      people.filter(() => random.chance(0.05)).map(({ id }) => [id, [random.pick(DOUBTS)]]),
    ),
    members: new Set([...WRITERS.slice(0, -1), ...people.flatMap(({ account }) => account ?? [])]),
    isShared: true,
  };
}

function recordOf(one: SyntheticPerson, random: Random): Person {
  const { id, sex, given, patronymic, family, born, died } = one;
  const isSaidDead = random.chance(died === undefined ? 0.05 : 0.8);
  return {
    id,
    name: { given, family, ...(patronymic && { patronymic }) },
    otherNames: random.chance(0.3) ? [otherName(one, random)] : [],
    ...(random.chance(0.9) && { sex }),
    events: [
      ...(random.chance(0.8) ? [event('birth', born, random)] : []),
      ...(random.chance(0.3) ? [event(random.pick(OTHER_EVENTS), born + 20, random)] : []),
      ...(isSaidDead ? [event('death', died ?? born + 40, random)] : []),
    ],
    ...(died === undefined && random.chance(0.2) && { account: `member-${id}` }),
  };
}

const otherName = ({ given, family }: SyntheticPerson, random: Random): OtherName => ({
  kind: random.pick(NAME_KINDS),
  given: `Друг-${given}`,
  ...(random.chance(0.5) && { family: `Друг-${family}` }),
  enteredBy: random.pick(WRITERS),
});

const event = (kind: LifeEventKind, year: number, random: Random): LifeEvent => ({
  kind,
  ...(random.chance(0.9) && { when: periodAround(year, random) }),
  ...(random.chance(0.8) && { settlement: `settlement-${random.int(1, 9)}` }),
  sources: random.chance(0.4) ? [`item-${random.int(1, 999)}`] : [],
  confirmedBy: random.chance(0.4) ? [random.pick(WRITERS)] : [],
  enteredBy: random.pick(WRITERS),
});

function periodAround(year: number, random: Random): Period {
  const day = dayIn(year, random);
  return random.pick<Period>([
    { earliest: day, latest: day },
    { earliest: day, latest: day },
    { earliest: `${year - 5}-01-01`, latest: `${year + 5}-12-31` },
    { earliest: `${year}-01-01` },
    { latest: `${year}-12-31` },
  ]);
}

const dayIn = (year: number, random: Random): Day =>
  `${year}-0${random.int(1, 9)}-${random.int(10, 28)}`;
