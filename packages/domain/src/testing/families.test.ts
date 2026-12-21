import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { patronymicOf } from '../names/forms.ts';
import { syntheticFamily, type SyntheticFamily, type SyntheticPerson } from './families.ts';

const TODAY = 2026;
const options = fc.record({
  seed: fc.integer({ min: 0, max: 2 ** 32 - 1 }),
  generations: fc.integer({ min: 5, max: 10 }),
});

/** Checks a statement for many families. */
function holds(check: (family: Indexed) => void): void {
  fc.assert(
    fc.property(options, (given) => {
      check(index(syntheticFamily({ ...given, today: TODAY })));
    }),
    { numRuns: 200 },
  );
}

interface Indexed extends SyntheticFamily {
  readonly person: (id: string) => SyntheticPerson;
  readonly birthParents: (id: string) => string[];
}

function index(family: SyntheticFamily): Indexed {
  const people = new Map(family.people.map((person) => [person.id, person]));
  return {
    ...family,
    person: (id) => {
      const found = people.get(id);
      if (!found) throw new Error(`${id} is not in the family`);
      return found;
    },
    birthParents: (id) =>
      family.parents.flatMap(({ child, parent, kind }) =>
        child === id && kind === 'birth' ? [parent] : [],
      ),
  };
}

describe('syntheticFamily', () => {
  it('gives the same family for the same seed, and another for another', () => {
    expect(syntheticFamily({ seed: 7 })).toEqual(syntheticFamily({ seed: 7 }));
    expect(syntheticFamily({ seed: 7 })).not.toEqual(syntheticFamily({ seed: 8 }));
  });

  it.each([4, 11, 6.5])('refuses %s generations', (generations) => {
    expect(() => syntheticFamily({ seed: 1, generations })).toThrow('5 to 10 generations');
  });

  it('has as many generations as asked', () => {
    fc.assert(
      fc.property(options, (given) => {
        const family = index(syntheticFamily(given));
        const depth = (id: string): number =>
          1 + Math.max(0, ...family.birthParents(id).map((parent) => depth(parent)));
        const deepest = Math.max(...family.people.map(({ id }) => depth(id)));
        // A child born before the last couples married adds one level at most.
        expect(deepest - given.generations).toBeGreaterThanOrEqual(0);
        expect(deepest - given.generations).toBeLessThanOrEqual(1);
      }),
      { numRuns: 30 },
    );
  });

  it('has parents who were alive and of an age to have children', () => {
    holds((family) => {
      for (const { child, parent, kind } of family.parents) {
        const [young, old] = [family.person(child), family.person(parent)];
        const age = young.born - old.born;
        if (kind === 'birth') {
          expect(age).toBeGreaterThanOrEqual(15);
          expect(age).toBeLessThanOrEqual(old.sex === 'female' ? 42 : 65);
        }
        expect(old.died ?? TODAY).toBeGreaterThanOrEqual(young.born);
      }
    });
  });

  it('has couples of living adults, and nobody in the future', () => {
    holds((family) => {
      for (const { wife, husband, from } of family.unions) {
        for (const partner of [family.person(wife), family.person(husband)]) {
          expect(from - partner.born).toBeGreaterThanOrEqual(18);
          expect(partner.died ?? TODAY).toBeGreaterThanOrEqual(from);
        }
      }
      for (const { born, died = born } of family.people) {
        expect(born).toBeLessThanOrEqual(died);
        expect(died).toBeLessThanOrEqual(TODAY);
      }
    });
  });

  it('has both living and dead people', () => {
    holds(({ people }) => {
      expect(people.some(({ died }) => died === undefined)).toBe(true);
      expect(people.some(({ died }) => died !== undefined)).toBe(true);
    });
  });

  it('has a second marriage, an unknown father, an adoption and cousins who married', () => {
    holds((family) => {
      const husbands = family.unions.map(({ husband }) => husband);
      expect(new Set(husbands).size).toBeLessThan(husbands.length);
      expect(family.people.some(({ id }) => family.birthParents(id).length === 1)).toBe(true);
      expect(family.parents.some(({ kind }) => kind === 'adoptive')).toBe(true);
      const grandparents = (id: string) => family.birthParents(id).flatMap(family.birthParents);
      expect(
        family.unions.some(({ wife, husband }) => {
          const hers = grandparents(wife);
          return grandparents(husband).some((id) => hers.includes(id));
        }),
      ).toBe(true);
    });
  });

  it('never marries brothers to sisters', () => {
    holds((family) => {
      for (const { wife, husband } of family.unions) {
        const shared = family
          .birthParents(wife)
          .filter((id) => family.birthParents(husband).includes(id));
        expect(shared).toEqual([]);
      }
    });
  });

  it('names people the Bulgarian way', () => {
    holds((family) => {
      for (const { id, sex, patronymic, family: name } of family.people) {
        const parents = family.birthParents(id).map(family.person);
        const father = parents.find((parent) => parent.sex === 'male');
        if (father) expect(patronymic).toBe(patronymicOf(father.given, sex));
        if (parents.length === 1) expect(patronymic).toBeUndefined();
        expect(name).toMatch(
          sex === 'female'
            ? /^(?:Примерова|Измислева|Несъществувалска|Образцина|Никойович)$/u
            : /^(?:Примеров|Измислев|Несъществувалски|Образцин|Никойович)$/u,
        );
      }
    });
  });
});
