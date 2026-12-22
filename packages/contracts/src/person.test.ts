import { redact, type Context, type Person } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { defineContract, type Answer } from './contract.ts';
import { aboutPerson } from './person.ts';

const text = z.string();
const getPerson = defineContract({
  method: 'GET',
  path: '/api/v1/person',
  summary: 'Only for this test',
  response: z.object({
    person: aboutPerson(
      z.object({
        name: z.object({ given: text.optional(), family: text.optional() }),
        events: z.array(z.object({ kind: text, settlement: text.optional() })).readonly(),
      }),
    ),
  }),
});

const PERSON: Person = {
  id: 'person-1',
  name: { given: 'Иван', family: 'Примеров' },
  otherNames: [],
  sex: 'male',
  events: [
    { kind: 'birth', settlement: 'place-1', sources: [], confirmedBy: [], enteredBy: 'member-1' },
  ],
};

const CONTEXT: Context = {
  age: 'grown',
  today: '2026-12-22',
  isShared: false,
  members: new Set(['member-1']),
  evidence: { doubts: [], childrenBornBy: [] },
};

/** The compiler reads this part: see contract.test.ts. */
it('accepts only what has gone through the visibility function', () => {
  // @ts-expect-error -- What comes straight from the database says nothing about who may see it.
  const leak: Answer<typeof getPerson> = { person: PERSON };
  const person = redact({ kind: 'member', id: 'member-1' }, PERSON, CONTEXT);
  // @ts-expect-error -- There may be nothing to show, and somebody has to think of that.
  const unsure: Answer<typeof getPerson> = { person };
  if (!person) throw new Error('A member sees the people of their tree.');
  const fine: Answer<typeof getPerson> = { person };
  expect(fine).toEqual(unsure);
  // What the contract does not name is dropped as well, for example who has entered something.
  expect(getPerson.response.parse(leak)).toEqual(getPerson.response.parse(fine));
  expect(getPerson.response.parse(fine)).toEqual({
    person: {
      name: { given: 'Иван', family: 'Примеров' },
      events: [{ kind: 'birth', settlement: 'place-1' }],
    },
  });
});
