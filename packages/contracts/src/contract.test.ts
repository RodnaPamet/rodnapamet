import { expect, it } from 'vitest';
import { z } from 'zod';
import { defineContract, nextPage, type Input, type Question } from './contract.ts';

const summary = 'Only for this test';
const response = z.object({});

/** The compiler reads this part. If a line stops being a mistake, the check of the types fails. */
it('does not compile when the parts do not fit the address or the method', () => {
  const params = z.object({ id: z.string() });
  // @ts-expect-error -- "{id}" has no schema.
  defineContract({ method: 'GET', path: '/api/v1/people/{id}', summary, response });
  // @ts-expect-error -- There is no "{id}" in the address.
  defineContract({ method: 'GET', path: '/api/v1/people', summary, response, params });
  // @ts-expect-error -- The schema names something else.
  defineContract({ method: 'GET', path: '/api/v1/people/{name}', summary, response, params });
  // @ts-expect-error -- A request that only reads has no body.
  defineContract({ method: 'GET', path: '/api/v1/people', summary, response, body: response });
  // @ts-expect-error -- Every address belongs to a version of the API.
  defineContract({ method: 'GET', path: '/api/people', summary, response });
  expect(params.shape).toHaveProperty('id');
});

it('does not compile when a form of another site leads nowhere, or anything else leads on', () => {
  const path = '/api/v1/returns';
  const isFromElsewhere = true;
  // @ts-expect-error -- The browser of the visitor would stop at our answer.
  defineContract({ method: 'POST', path, summary, response: nextPage, isFromElsewhere });
  // @ts-expect-error -- It does not say where to.
  defineContract({ method: 'POST', path, summary, response, isFromElsewhere, status: 303 });
  // @ts-expect-error -- Our own pages decide themselves what comes next.
  defineContract({ method: 'POST', path, summary, response: nextPage, status: 303 });
  // @ts-expect-error -- It does not say where the file is.
  defineContract({ method: 'GET', path, summary, response, status: 307 });
  expect(path).toBeTruthy();
});

it.each([
  ['/vhod', true],
  ['/en/sign-in#code=1', true],
  ['', false],
  ['//example.org', false],
  ['/\\example.org', false],
  ['https://example.org', false],
])('takes "%s" for a page of ours: %s', (address, isOurs) => {
  expect(nextPage.safeParse({ address }).success).toBe(isOurs);
});

it('tells what goes in from what comes out', () => {
  const contract = defineContract({
    method: 'GET',
    path: '/api/v1/people',
    summary,
    response,
    query: z.object({ born: z.coerce.number<string>() }),
  });
  const question: Question<typeof contract> = { query: { born: '1901' } };
  const input: Input<typeof contract> = { query: contract.query.parse(question.query) };
  expect(input.query.born).toBe(1901);
});
