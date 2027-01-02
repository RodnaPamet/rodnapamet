import type { Age, Day } from '../access/age.ts';
import { initialsOf, type Relation, type ShownAs } from '../archive/interview.ts';
import {
  isGone,
  type Declared,
  type Mention,
  type MentionRole,
  type Position,
} from '../archive/mention.ts';
import type { Sex } from '../names/forms.ts';
import type { Viewer } from '../privacy/viewer.ts';
import { withEvidence } from './evidence.ts';
import { deathToldBy, livingStatus, type Evidence, type LivingStatus } from './living.ts';
import type {
  LifeEvent,
  LifeEventKind,
  Name,
  OtherName,
  OtherNameKind,
  ParentKind,
  ParentLink,
  Partnership,
  Period,
  Person,
  Tree,
} from './person.ts';
import type { Shown } from './shown.ts';

export type ShownPerson = Shown<{
  readonly id: string;
  /** Outside the tree always "deceased". */
  readonly status: LivingStatus;
  readonly isYou?: true;
  readonly name: Name;
  readonly otherNames: readonly (Name & { readonly kind: OtherNameKind })[];
  readonly sex?: Sex;
  readonly events: readonly {
    readonly kind: LifeEventKind;
    readonly when?: Period;
    readonly settlement?: string;
  }[];
}>;

export type ShownParentLink = Shown<{
  readonly child: string;
  readonly parent: string;
  /** Whoever may not know the kind gets "parent", also when there is nothing to hide. */
  readonly kind: ParentKind | 'parent';
}>;

export type ShownPartnership = Shown<{
  readonly partners: readonly [string, string];
  readonly when?: Period;
}>;

export interface ShownTree {
  readonly people: readonly ShownPerson[];
  readonly parents: readonly ShownParentLink[];
  readonly partnerships: readonly ShownPartnership[];
}

/** Somebody who speaks in a recording, with what they have agreed to. */
export interface Speaker extends Mention {
  /** On the day of the recording. */
  readonly age: number | null;
  /** What they are to the contributor. */
  readonly relation: Relation;
  /** Where they are from, with the name of the region in addresses. A place beyond the border has none. */
  readonly home: { readonly settlement: string; readonly region: string | null } | null;
  readonly shownAs: ShownAs;
  /** They have agreed that everybody reads their name, and have not changed their mind. */
  readonly isNamed: boolean;
}

export type ShownSpeaker = Shown<{
  readonly id: string;
  readonly name?: string;
  readonly initials?: string;
  readonly bornIn?: number;
  readonly diedIn?: number;
  readonly age?: number;
  readonly settlement?: string;
  readonly region?: string;
  /** What the contributor has said, and what they have chosen. Only the contributor reads it. */
  readonly declared?: Declared;
  /** They are said to have died, and nobody but the contributor has said so. */
  readonly isDoubtful?: boolean;
  readonly relation?: Relation;
  readonly shownAs?: ShownAs;
}>;

/** Somebody in an item of the archive. */
export type ShownMention = Shown<{
  readonly id: string;
  readonly role: MentionRole;
  readonly name: string;
  readonly bornIn?: number;
  readonly diedIn?: number;
  readonly position?: Position;
  /** What the contributor has said. Only the contributor reads it. */
  readonly declared?: Declared;
  /** They are said to have died, and nobody but the contributor has said so. */
  readonly isDoubtful?: boolean;
}>;

export interface Looking {
  readonly age: Age;
  readonly today: Day;
}

/** What has to be known besides the person. */
export interface Context extends Looking, Pick<Tree, 'isShared' | 'members'> {
  readonly evidence: Evidence;
}

/** What this viewer may see of a person, or nothing if they may not even know that there is one. */
export function redact(viewer: Viewer, person: Person, context: Context): ShownPerson | undefined {
  const sight = sightOf(viewer, person, context);
  return sight && personIn(sight, person);
}

/**
 * What this viewer may see of a tree. For somebody outside it a tree with nobody to show is not there, like
 * one that never was.
 */
export function redactTree(viewer: Viewer, tree: Tree, looking: Looking): ShownTree | undefined {
  const { isShared, members } = tree;
  const sights = new Map<string, Sight>();
  const people = withEvidence(tree, looking.today).flatMap(({ person, evidence }) => {
    const sight = sightOf(viewer, person, { ...looking, isShared, members, evidence });
    if (!sight) return [];
    sights.set(person.id, sight);
    return personIn(sight, person);
  });
  if (people.length === 0 && memberOf(tree, viewer) === undefined) return undefined;
  return {
    people,
    parents: tree.parents.flatMap((link) => {
      const [child, parent] = [sights.get(link.child), sights.get(link.parent)];
      return child && parent ? parentIn(child, link) : [];
    }),
    partnerships: tree.partnerships.flatMap((partnership) => {
      const [one, other] = partnership.partners.map((id) => sights.get(id));
      return one && other ? partnershipIn([one, other], partnership) : [];
    }),
  };
}

/** How somebody sees one person. Without it they do not see that person at all. */
interface Sight {
  readonly status: LivingStatus;
  /** The viewer, if they belong to the tree. */
  readonly member: string | undefined;
  readonly isYou: boolean;
  /** Whether nothing is kept from them that others have written about themselves. */
  readonly isGrownYou: boolean;
  /** Whether they may read what this member has written about the person. */
  readonly mayRead: (writer: string) => boolean;
}

/**
 * Has no place for a role: a steward and our staff see what everybody sees. Whoever has to see more opens
 * it with a reason, which is written down (step 3.7).
 */
function sightOf(viewer: Viewer, person: Person, context: Context): Sight | undefined {
  const status = livingStatus(person, context.evidence, context.today);
  const member = memberOf(context, viewer);
  if (member === undefined && !(context.isShared && status === 'deceased')) return undefined;
  const isYou = member !== undefined && person.account === member;
  // Otherwise somebody could call a living relative dead and read what others have written about them.
  const saysDeceased = status === 'said_deceased' ? deathToldBy(person) : new Set<string>();
  return {
    status,
    member,
    isYou,
    isGrownYou: isYou && context.age === 'grown',
    mayRead: (writer) =>
      status === 'deceased' || isYou || writer === member || saysDeceased.has(writer),
  };
}

const memberOf = ({ members }: Pick<Tree, 'members'>, viewer: Viewer): string | undefined =>
  viewer.kind === 'member' && members.has(viewer.id) ? viewer.id : undefined;

function personIn(sight: Sight, { id, name, otherNames, sex, events }: Person): ShownPerson {
  return shown({
    id,
    status: sight.status,
    ...(sight.isYou && { isYou: true as const }),
    name: nameIn(name),
    otherNames: otherNames
      .filter((other) => mayReadName(sight, other))
      .map((other) => ({ kind: other.kind, ...nameIn(other) })),
    ...(sex && { sex }),
    events: events.filter(({ enteredBy }) => sight.mayRead(enteredBy)).map(eventIn),
  });
}

/** A former name can tell of an adoption or a renaming. */
function mayReadName(sight: Sight, { kind, enteredBy }: OtherName): boolean {
  if (kind !== 'former' || enteredBy === sight.member) return sight.mayRead(enteredBy);
  if (sight.isYou) return sight.isGrownYou;
  return sight.member !== undefined && sight.mayRead(enteredBy);
}

/** Of whom an item tells, and to whom all of it is told. */
export interface ToldOf {
  /** Without one it is for everybody, on a page that is the same for all. */
  readonly contributor: string | null;
  /** The one of us who looks at it at this moment, before anybody else may. */
  readonly reviewer?: string;
  readonly when: Period;
}

/** Nobody can judge what stands in an item without reading whom it names. That is for one of us, and for a day. */
const readsAll = (viewer: Viewer, { contributor, reviewer }: ToldOf): boolean =>
  viewer.kind === 'member' && (viewer.id === contributor || viewer.id === reviewer);

/**
 * The people in an item whom this viewer may read about. The contributor reads what they have written
 * themselves, and so does whoever of us looks at it. Everybody else reads only about the dead, and nothing tells
 * that somebody is left out.
 */
export function redactMentions(
  viewer: Viewer,
  item: ToldOf,
  mentions: readonly Mention[],
  today: Day,
): readonly ShownMention[] {
  const isTheirs = readsAll(viewer, item);
  return mentions
    .filter((mention) => isTheirs || isGone(mention, item.when, today))
    .map((mention) => {
      const { id, role, name, bornIn, diedIn, position, declared } = mention;
      return shown({
        ...{ id, role, name },
        ...(bornIn !== null && { bornIn }),
        ...(diedIn !== null && { diedIn }),
        ...(position && { position }),
        ...(isTheirs && { declared, ...doubtOf(mention, item, today) }),
      });
    });
}

/** Whether somebody else has to say that they have died, before everybody reads their name. */
const doubtOf = (mention: Mention, item: ToldOf, today: Day) =>
  mention.declared === 'deceased' && !isGone(mention, item.when, today) && { isDoubtful: true };

/**
 * The people who speak in a recording. A voice can be recognised, so each of them has agreed before anybody hears it,
 * but what stands beside it is for them to choose: their initials, or how old they were and from which region. Name and
 * settlement are for those who have agreed to that as well. Of the dead everybody reads also the years.
 */
export function redactSpeakers(
  viewer: Viewer,
  item: ToldOf,
  speakers: readonly Speaker[],
  today: Day,
): readonly ShownSpeaker[] {
  const isTheirs = readsAll(viewer, item);
  return speakers.map((speaker) => {
    const { id, name, bornIn, diedIn, age, home, shownAs, isNamed, declared, relation } = speaker;
    const aged = age !== null && { age };
    const isOpen = isTheirs || isGone(speaker, item.when, today);
    if (isOpen || isNamed)
      return shown({
        ...{ id, name, ...aged },
        ...(isOpen && bornIn !== null && { bornIn }),
        ...(isOpen && diedIn !== null && { diedIn }),
        ...(home && { settlement: home.settlement }),
        ...(isTheirs && { declared, relation, shownAs, ...doubtOf(speaker, item, today) }),
      });
    if (shownAs === 'initials') return shown({ id, initials: initialsOf(name) });
    return shown({ id, ...aged, ...(home?.region && { region: home.region }) });
  });
}

const nameIn = ({ given, patronymic, family }: Name): Name => ({
  ...(given && { given }),
  ...(patronymic && { patronymic }),
  ...(family && { family }),
});

const eventIn = ({ kind, when, settlement }: LifeEvent) => ({
  kind,
  ...(when && { when }),
  ...(settlement && { settlement }),
});

/** That a child was adopted is for the child to tell, and nobody tells it to a child. */
function parentIn(child: Sight, { kind, enteredBy, ...link }: ParentLink): ShownParentLink {
  const mayKnow = kind === 'step' || enteredBy === child.member || child.isGrownYou;
  return shown({ child: link.child, parent: link.parent, kind: mayKnow ? kind : 'parent' });
}

function partnershipIn(
  sights: readonly [Sight, Sight],
  { partners, when, enteredBy }: Partnership,
): ShownPartnership {
  const mayRead =
    sights.some(({ isYou }) => isYou) || sights.every((sight) => sight.mayRead(enteredBy));
  return shown({ partners, ...(when && mayRead && { when }) });
}

/** The only place in all of the code that says so. */
const shown = <T extends object>(data: T): Shown<T> => data as Shown<T>;
