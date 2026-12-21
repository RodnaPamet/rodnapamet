import type { Shown } from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { z } from 'zod';
import { defineContract, type Answer } from './contract.ts';
import { aboutPerson } from './person.ts';

const getPerson = defineContract({
  method: 'GET',
  path: '/api/v1/person',
  summary: 'Only for this test',
  response: z.object({ person: aboutPerson(z.object({ name: z.string() })) }),
});

/** The compiler reads this part: see contract.test.ts. */
it('accepts only what has gone through the visibility function', () => {
  const row = { name: 'Иван Примеров' };
  // @ts-expect-error -- A row straight from the database says nothing about who may see it.
  const leak: Answer<typeof getPerson> = { person: row };
  const fine: Answer<typeof getPerson> = { person: row as Shown<typeof row> };
  expect(getPerson.response.parse(fine)).toEqual(leak);
});

it('drops what the contract does not name', () => {
  const answer = { person: { name: 'Иван Примеров', birthday: '1990-01-01' } };
  expect(getPerson.response.parse(answer)).toEqual({ person: { name: 'Иван Примеров' } });
});
