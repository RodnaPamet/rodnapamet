import { familyNameFor, patronymicOf, type Sex } from '../names/forms.ts';
import { seededRandom, type Random } from './random.ts';

export interface SyntheticPerson {
  readonly id: string;
  readonly sex: Sex;
  readonly given: string;
  /** Missing when the father is unknown. */
  readonly patronymic?: string;
  readonly family: string;
  readonly born: number;
  /** Missing while the person lives. */
  readonly died?: number;
}

export interface SyntheticUnion {
  readonly wife: string;
  readonly husband: string;
  readonly from: number;
}

export interface SyntheticParent {
  readonly child: string;
  readonly parent: string;
  readonly kind: 'adoptive' | 'birth';
}

export interface SyntheticFamily {
  readonly people: readonly SyntheticPerson[];
  readonly unions: readonly SyntheticUnion[];
  readonly parents: readonly SyntheticParent[];
}

export interface FamilyOptions {
  readonly seed: number;
  /** From 5 to 10. */
  readonly generations?: number;
  /** The year that counts as now. The youngest child is born in it. */
  readonly today?: number;
}

const GIVEN: Record<Sex, readonly [string, ...string[]]> = {
  female: ['Мария', 'Елена', 'Рада', 'Стояна', 'Гергана', 'Цветана', 'Неделя', 'Калина', 'Велика'],
  male: ['Иван', 'Георги', 'Димитър', 'Петър', 'Никола', 'Стоян', 'Васил', 'Илия', 'Христо'],
};

/** "Example", "Invented", "Nonexistent": nobody has these names, so nobody can be meant. */
const FAMILY = ['Примеров', 'Измислев', 'Несъществувалски', 'Образцин', 'Никойович'] as const;

const MOTHER = { min: 18, max: 42 } as const;
/** Couples per generation. Without a limit ten generations would be a whole town. */
const MOST_COUPLES = 6;

interface Draft {
  readonly id: string;
  readonly sex: Sex;
  readonly given: string;
  readonly patronymic?: string;
  readonly family: string;
  readonly born: number;
  readonly grandparents: ReadonlySet<Draft>;
  readonly parents: readonly Draft[];
  /** Nobody dies before this year, for example before a child is born. */
  aliveIn: number;
  died?: number;
}

interface Couple {
  readonly wife: Draft;
  readonly husband: Draft;
  readonly from: number;
}

/**
 * Invents a family with everything that makes real ones hard: a widow or widower who marries again,
 * an unknown father, an adopted child, and cousins who marry. Each happens at least once.
 */
export function syntheticFamily({
  seed,
  generations = 7,
  today = 2026,
}: FamilyOptions): SyntheticFamily {
  if (!Number.isInteger(generations) || generations < 5 || generations > 10) {
    throw new RangeError('A synthetic family has 5 to 10 generations.');
  }
  // Years count from the founders' birth. They become real years at the end.
  const family = new Builder(seededRandom(seed));
  let couples = [family.couple(family.stranger('female', 0))];
  let children: Draft[] = [];
  for (let generation = 2; generation <= generations; generation += 1) {
    if (children.length > 0) couples = family.marry(children);
    children = couples.flatMap((couple, index) => family.children(couple, index));
  }
  return family.finish(today);
}

class Builder {
  readonly #random: Random;
  readonly #people: Draft[] = [];
  readonly #unions: Couple[] = [];
  readonly #parents: SyntheticParent[] = [];

  constructor(random: Random) {
    this.#random = random;
  }

  /** Somebody who joins the family from outside, with parents nobody wrote down. */
  stranger(sex: Sex, born: number): Draft {
    const father = this.#random.pick(GIVEN.male);
    return this.#add({ sex, born, family: this.#random.pick(FAMILY), father, parents: [] });
  }

  couple(one: Draft, other = this.#spouseFor(one)): Couple {
    const [wife, husband] = one.sex === 'female' ? [one, other] : [other, one];
    const from = Math.max(wife.born, husband.born) + this.#random.int(18, 22);
    return this.#unite({ wife, husband, from });
  }

  children(couple: Couple, index: number): Draft[] {
    // Always a son and a daughter, so that cousins can meet in the next generation.
    const son = this.#birth(couple, 'male', 0);
    const daughter = this.#birth(couple, 'female', 1);
    const more = Array.from({ length: this.#random.int(0, 3) }, (_, i) =>
      this.#birth(couple, this.#random.pick(['female', 'male']), i + 2),
    );
    if (index === 0) this.#childWithoutFather(daughter);
    if (index === 0 || this.#random.chance(0.05)) this.#adopt(couple);
    const again = index === 0 || this.#random.chance(0.1) ? [this.#secondMarriage(couple)] : [];
    return [son, daughter, ...more, ...again];
  }

  /** Marries one pair of cousins if there is one, and most others to strangers. */
  marry(children: readonly Draft[]): Couple[] {
    const cousins = findCousins(children);
    const couples = cousins ? [this.couple(...cousins)] : [];
    for (const child of children) {
      if (couples.length === MOST_COUPLES) break;
      if (cousins?.includes(child) || (couples.length > 2 && this.#random.chance(0.2))) continue;
      couples.push(this.couple(child));
    }
    return couples;
  }

  finish(today: number): SyntheticFamily {
    const start = today - Math.max(...this.#people.map(({ born }) => born));
    return {
      people: this.#people.map((draft) => {
        const { id, sex, given, patronymic, born } = draft;
        const died = draft.died ?? Math.max(draft.aliveIn, born + this.#random.int(0, 95));
        return {
          ...{ id, sex, given, family: familyNameFor(draft.family, sex), born: start + born },
          ...(patronymic && { patronymic }),
          ...(start + died <= today && { died: start + died }),
        };
      }),
      unions: this.#unions.map(({ wife, husband, from }) => ({
        wife: wife.id,
        husband: husband.id,
        from: start + from,
      })),
      parents: this.#parents,
    };
  }

  #spouseFor(person: Draft): Draft {
    const sex = person.sex === 'female' ? 'male' : 'female';
    return this.stranger(sex, person.born + this.#random.int(-3, 3));
  }

  #unite(couple: Couple): Couple {
    couple.wife.aliveIn = Math.max(couple.wife.aliveIn, couple.from);
    couple.husband.aliveIn = Math.max(couple.husband.aliveIn, couple.from);
    this.#unions.push(couple);
    return couple;
  }

  #birth({ wife, husband, from }: Couple, sex: Sex, order: number): Draft {
    const latest = wife.born + MOTHER.max;
    const born = Math.min(from + 1 + order * 2 + this.#random.int(0, 1), latest);
    wife.aliveIn = Math.max(wife.aliveIn, born);
    husband.aliveIn = Math.max(husband.aliveIn, born);
    const parents = [wife, husband];
    const { given: father, family } = husband;
    return this.#add({ sex, born, family, father, parents });
  }

  /** The wife dies, and the husband marries a younger woman and has another child. */
  #secondMarriage({ wife, husband }: Couple): Draft {
    wife.died = Math.max(wife.aliveIn, husband.aliveIn) + this.#random.int(0, 3);
    const second = this.stranger('female', wife.died - this.#random.int(20, 30));
    const couple = this.#unite({ wife: second, husband, from: wife.died + 1 });
    return this.#birth(couple, this.#random.pick(['female', 'male']), 0);
  }

  /** Born before the mother married, and carries her family name. */
  #childWithoutFather(mother: Draft): void {
    const born = mother.born + MOTHER.min;
    mother.aliveIn = born;
    const sex: Sex = this.#random.pick(['female', 'male']);
    this.#add({ sex, born, family: mother.family, parents: [mother] });
  }

  #adopt({ wife, husband, from }: Couple): void {
    const child = this.stranger(this.#random.pick(['female', 'male']), from + 2);
    child.aliveIn = Math.max(child.aliveIn, child.born + 3);
    for (const parent of [wife, husband]) {
      parent.aliveIn = Math.max(parent.aliveIn, child.born + 1);
      this.#parents.push({ child: child.id, parent: parent.id, kind: 'adoptive' });
    }
  }

  #add(person: {
    readonly sex: Sex;
    readonly born: number;
    /** As a man carries it. */
    readonly family: string;
    readonly father?: string;
    readonly parents: readonly Draft[];
  }): Draft {
    const { sex, born, father, parents } = person;
    const draft: Draft = {
      id: `person-${this.#people.length + 1}`,
      sex,
      given: this.#random.pick(GIVEN[sex]),
      ...(father && { patronymic: patronymicOf(father, sex) }),
      family: person.family,
      born,
      parents,
      grandparents: new Set(parents.flatMap((parent) => parent.parents)),
      aliveIn: born,
    };
    this.#people.push(draft);
    for (const parent of parents) {
      this.#parents.push({ child: draft.id, parent: parent.id, kind: 'birth' });
    }
    return draft;
  }
}

/** A woman and a man who share a grandparent but no parent, and are close in age. */
function findCousins(people: readonly Draft[]): [Draft, Draft] | undefined {
  for (const woman of people.filter(({ sex }) => sex === 'female')) {
    const man = people.find(
      (other) =>
        other.sex === 'male' &&
        Math.abs(other.born - woman.born) <= 12 &&
        !other.parents.some((parent) => woman.parents.includes(parent)) &&
        [...other.grandparents].some((ancestor) => woman.grandparents.has(ancestor)),
    );
    if (man) return [woman, man];
  }
  return undefined;
}
