import type { Day } from '../access/age.ts';
import type { Sex } from '../names/forms.ts';

/**
 * When something was, as far as anybody knows. A day that is known has it at both ends, "about 1910" has two
 * different ends, and "before 1880" has only the later one.
 */
export interface Period {
  readonly earliest?: Day;
  readonly latest?: Day;
}

/** Whatever is written about a person has a writer, who may always read it again. */
interface Written {
  /** Id of a member. */
  readonly enteredBy: string;
}

export interface Name {
  readonly given?: string;
  readonly patronymic?: string;
  readonly family?: string;
}

/**
 * "birth" is the name before a marriage. A name that was changed in another way, by an adoption or in one
 * of the renaming campaigns, is "former", because it stays inside the family.
 */
export type OtherNameKind = 'baptismal' | 'birth' | 'former' | 'married' | 'nickname';

export interface OtherName extends Name, Written {
  readonly kind: OtherNameKind;
}

/**
 * A marriage is not among them. It is about two people, and in the life of one of them it would tell that
 * there is another.
 */
export type LifeEventKind = 'baptism' | 'birth' | 'burial' | 'death' | 'migration' | 'service';

export interface LifeEvent extends Written {
  readonly kind: LifeEventKind;
  readonly when?: Period;
  /** Id of a town or village. */
  readonly settlement?: string;
  /**
   * Items of the archive that show it and that somebody of us has looked at. A title that the writer has
   * typed is no source.
   */
  readonly sources: readonly string[];
  /** Members who say the same. */
  readonly confirmedBy: readonly string[];
}

/** One person in one tree. Free text and pictures are not here, because no function can check them. */
export interface Person {
  readonly id: string;
  /** What they are called now, or were called last. */
  readonly name: Name;
  readonly otherNames: readonly OtherName[];
  readonly sex?: Sex;
  readonly events: readonly LifeEvent[];
  /** The member who has shown that this is them. They live for as long as they have an account. */
  readonly account?: string;
}

export type ParentKind = 'adoptive' | 'biological' | 'foster' | 'step' | 'unknown';

export interface ParentLink extends Written {
  readonly child: string;
  readonly parent: string;
  readonly kind: ParentKind;
}

export interface Partnership extends Written {
  readonly partners: readonly [string, string];
  readonly when?: Period;
}

/** Why somebody counts as living whatever else is written. One reason is enough. */
export type Doubt =
  /** Somebody else has the same person in their tree, as living. */
  | 'linked_living'
  /** Two members do not agree about the death. */
  | 'disputed'
  /** Anybody can tell us that a person is alive, also without an account. */
  | 'reported_alive'
  /** The record does not fit what is known about the relatives, for example a wrong century. */
  | 'unlikely';

export interface Tree {
  readonly people: readonly Person[];
  /** One for each child and parent, whoever enters it first. */
  readonly parents: readonly ParentLink[];
  readonly partnerships: readonly Partnership[];
  /** By the id of the person. */
  readonly doubts: ReadonlyMap<string, readonly Doubt[]>;
  /** Who belongs to the tree now, whatever they may do in it. */
  readonly members: ReadonlySet<string>;
  /** Whether its owner shows the deceased to everybody. */
  readonly isShared: boolean;
}
