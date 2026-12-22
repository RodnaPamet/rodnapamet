import * as contracts from '@rodnapamet/contracts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { newTask, readAnswer } from './tasks.ts';

vi.mock('@rodnapamet/contracts', { spy: true });

const [SECRET, QUESTION] = ['secret of the test', ['POST', '/api/v1/sessions', 'about ana']];

it('is solved by our own clients, and takes them some work', { timeout: 30_000 }, async () => {
  const task = newTask(SECRET, QUESTION, 1);
  const answer = await contracts.solveTask(task);
  expect(readAnswer(SECRET, QUESTION, answer)?.seconds).toBeGreaterThan(500);
  const [, number] = answer.split('.');
  expect(readAnswer(SECRET, QUESTION, `${task.challenge}.${Number(number) + 1}`)).toBeUndefined();
});

it('grows by a zero each time that the requests double, up to an end', () => {
  const zeros = [1, 2, 3, 4, 7, 8, 1000, 1_000_000].map(
    (tooMany) => newTask(SECRET, QUESTION, tooMany).zeros,
  );
  expect(zeros).toEqual([16, 17, 17, 18, 18, 19, 19, 19]);
});

it('is another one each time', () => {
  const challenges = [1, 1, 1].map((many) => newTask(SECRET, QUESTION, many).challenge);
  expect(new Set(challenges).size).toBe(3);
});

describe('an answer that is right', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-22T08:00:00Z') });
    vi.mocked(contracts.isSolved).mockReturnValue(true);
    return () => {
      vi.useRealTimers();
      vi.mocked(contracts.isSolved).mockReset();
    };
  });

  it('is good for ten minutes', () => {
    const answer = `${newTask(SECRET, QUESTION, 1).challenge}.7`;
    const read = readAnswer(SECRET, QUESTION, answer);
    expect(read?.seconds).toBe(600);
    expect(contracts.isSolved).toHaveBeenLastCalledWith(answer, 16);
    vi.setSystemTime('2026-12-22T08:09:59Z');
    expect(readAnswer(SECRET, QUESTION, answer)).toEqual({ task: read?.task, seconds: 1 });
    vi.setSystemTime('2026-12-22T08:10:00Z');
    expect(readAnswer(SECRET, QUESTION, answer)).toBeUndefined();
  });

  it('is about the same task however its last letter is spelled', () => {
    // The last of 39 letters carries six bits, of which only four belong to the 29 bytes.
    const { challenge } = newTask(SECRET, QUESTION, 1);
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const next = letters.charAt(letters.indexOf(challenge.slice(-1)) + 1);
    const one = readAnswer(SECRET, QUESTION, `${challenge}.7`);
    expect(one).toBeDefined();
    expect(readAnswer(SECRET, QUESTION, `${challenge.slice(0, -1)}${next}.7`)).toEqual(one);
  });

  it('has to be written as we ask for it', () => {
    const { challenge } = newTask(SECRET, QUESTION, 1);
    const wrong = [
      null,
      '',
      challenge,
      `${challenge}.`,
      `${challenge}.7 `,
      `${challenge}.x`,
      'x.7',
    ];
    for (const each of wrong) expect(readAnswer(SECRET, QUESTION, each), `${each}`).toBeUndefined();
  });

  it('needs a task that we have made, for this very question', () => {
    const { challenge } = newTask(SECRET, QUESTION, 1);
    // Somebody writes into the task that one zero is enough.
    const bytes = Buffer.from(challenge, 'base64url');
    bytes.writeUInt8(1, 4);
    expect(readAnswer(SECRET, QUESTION, `${bytes.toString('base64url')}.7`)).toBeUndefined();
    const another = ['POST', '/api/v1/sessions', 'about boris'];
    expect(readAnswer(SECRET, another, `${challenge}.7`)).toBeUndefined();
    expect(readAnswer('another secret', QUESTION, `${challenge}.7`)).toBeUndefined();
  });
});
