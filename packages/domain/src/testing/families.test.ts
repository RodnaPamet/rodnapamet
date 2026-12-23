import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { patronymicOf } from '../names/forms.ts';
import { syntheticFamily, type SyntheticFamily, type SyntheticPerson } from './families.ts';

const TODAY = 2026;
const options = fc.record({
  seed: fc.integer({ min: 0, max: 2 ** 32 - 1 }),
  generations: fc.integer({ min: 5, max: 10 }),
});

/**
 * Checks a statement for many families. Together they have hundreds of thousands of people, so a check
 * collects what is wrong and calls expect once: a call for each person takes most of the time.
 */
function holds(check: (family: Indexed) => void): Promise<void> {
  return fc.assert(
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
  const births = Map.groupBy(
    family.parents.filter(({ kind }) => kind === 'birth'),
    ({ child }) => child,
  );
  return {
    ...family,
    person: (id) => {
      const found = people.get(id);
      if (!found) throw new Error(`${id} is not in the family`);
      return found;
    },
    birthParents: (id) => births.get(id)?.map(({ parent }) => parent) ?? [],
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

  it('has as many generations as asked', async () => {
    await fc.assert(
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

  it('has parents who were alive and of an age to have children', async () => {
    await holds((family) => {
      const wrong = family.parents.filter(({ child, parent, kind }) => {
        const [young, old] = [family.person(child), family.person(parent)];
        const age = young.born - old.born;
        const fits = age >= 15 && age <= (old.sex === 'female' ? 42 : 65);
        return (kind === 'birth' && !fits) || (old.died ?? TODAY) < young.born;
      });
      expect(wrong).toEqual([]);
    });
  });

  it('has couples of living adults, and nobody in the future', async () => {
    await holds((family) => {
      const early = family.unions.filter(({ wife, husband, from }) =>
        [family.person(wife), family.person(husband)].some(
          ({ born, died = TODAY }) => from - born < 18 || died < from,
        ),
      );
      expect(early).toEqual([]);
      const wrong = family.people.filter(({ born, died = born }) => died < born || died > TODAY);
      expect(wrong).toEqual([]);
    });
  });

  it('has both living and dead people', async () => {
    await holds(({ people }) => {
      expect(people.some(({ died }) => died === undefined)).toBe(true);
      expect(people.some(({ died }) => died !== undefined)).toBe(true);
    });
  });

  it('has a second marriage, an unknown father, an adoption and cousins who married', async () => {
    await holds((family) => {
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

  it('never marries brothers to sisters', async () => {
    await holds((family) => {
      for (const { wife, husband } of family.unions) {
        const shared = family
          .birthParents(wife)
          .filter((id) => family.birthParents(husband).includes(id));
        expect(shared).toEqual([]);
      }
    });
  });

  it('names people the Bulgarian way', async () => {
    const names = {
      female: /^(?:Примерова|Измислева|Несъществувалска|Образцина|Никойович)$/u,
      male: /^(?:Примеров|Измислев|Несъществувалски|Образцин|Никойович)$/u,
    };
    await holds((family) => {
      // One comparison per family: one per person takes too long on a busy computer.
      const given = family.people.map(({ id, patronymic }) => ({ id, patronymic }));
      const expected = family.people.map(({ id, sex, patronymic }) => {
        const parents = family.birthParents(id).map(family.person);
        const father = parents.find((parent) => parent.sex === 'male');
        if (father) return { id, patronymic: patronymicOf(father.given, sex) };
        return { id, patronymic: parents.length === 1 ? undefined : patronymic };
      });
      expect(given).toEqual(expected);
      expect(family.people.filter(({ sex, family: name }) => !names[sex].test(name))).toEqual([]);
    });
  });
});
