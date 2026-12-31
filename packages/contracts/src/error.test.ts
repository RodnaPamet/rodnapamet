import { describe, expect, it } from 'vitest';
import { ERROR_CODES, errorBody, Refusal, type ErrorCode } from './error.ts';

const CODES = Object.keys(ERROR_CODES) as ErrorCode[];

describe('Refusal', () => {
  it.each(CODES)(
    'says %s with an error status, an explanation and the id of the request',
    (code) => {
      const refusal = new Refusal(code);
      const body = refusal.toBody('r-1');
      expect(errorBody.parse(body)).toEqual(body);
      expect(body.error).toEqual({ code, message: refusal.message, requestId: 'r-1' });
      expect(refusal.message).toMatch(/^[A-Z].+\.$/u);
      expect(refusal.status).toBeGreaterThanOrEqual(400);
      expect(refusal.status).toBeLessThan(600);
    },
  );

  it('names the fields that were wrong', () => {
    const refusal = new Refusal('bad_request', { fields: ['body.name'] });
    expect(refusal.toBody('r-1').error.fields).toEqual(['body.name']);
  });

  it('brings the task that has to be done first', () => {
    const task = { challenge: 'c', zeros: 16 };
    const body = new Refusal('task_required', { task }).toBody('r-1');
    expect(errorBody.parse(body).error.task).toEqual(task);
  });

  it('says where the second step belongs', () => {
    const secondStep = { id: '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b' };
    const body = new Refusal('second_step', { secondStep }).toBody('r-1');
    expect(errorBody.parse(body).error.secondStep).toEqual(secondStep);
  });

  it('names the item that has the same file', () => {
    const duplicateOf = '0197a3c4-5b6d-7e8f-9a0b-1c2d3e4f5a6b';
    const body = new Refusal('conflict', { duplicateOf }).toBody('r-1');
    expect(errorBody.parse(body).error.duplicateOf).toBe(duplicateOf);
  });
});

it('is not mistaken for something with internals in it', () => {
  const error = { message: 'x', requestId: 'r-1' };
  expect(errorBody.safeParse({ error: { ...error, code: 'sql_error' } }).success).toBe(false);
  const parsed = errorBody.parse({ error: { ...error, code: 'internal', stack: 'at …' } });
  expect(parsed.error).not.toHaveProperty('stack');
});
