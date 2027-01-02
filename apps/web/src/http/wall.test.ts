import { randomBytes } from 'node:crypto';
import { expect, it } from 'vitest';
import { turnedAway } from './wall.ts';

const PASSWORD = `${randomBytes(9).toString('hex')}:with-a-colon`;
const basic = (text: string) => `Basic ${Buffer.from(text).toString('base64')}`;
const withHeader = (authorization?: string) => new Headers(authorization ? { authorization } : {});

it('is not there without a password', () => {
  expect(turnedAway(withHeader(), {})).toBeUndefined();
});

it.each([
  ['any name', basic(`ivan:${PASSWORD}`)],
  ['no name', basic(`:${PASSWORD}`)],
  ['another way to write "Basic"', basic(`ivan:${PASSWORD}`).replace('Basic', 'BASIC')],
])('opens for the password with %s', (_, header) => {
  expect(turnedAway(withHeader(header), { stagingPassword: PASSWORD })).toBeUndefined();
  expect(turnedAway(withHeader(header), { closedPassword: PASSWORD })).toBeUndefined();
});

it.each([
  ['nothing', undefined],
  ['no password', basic('ivan:')],
  ['the password as a name', basic(`${PASSWORD}x:`)],
  ['a part of the password', basic(`ivan:${PASSWORD.slice(0, -1)}`)],
  ['more than the password', basic(`ivan:${PASSWORD}1`)],
  ['as many other letters', basic(`ivan:${'x'.repeat(PASSWORD.length)}`)],
  ['the password unwrapped', `Basic ${PASSWORD}`],
  ['the password of another kind', basic(`ivan:${PASSWORD}`).replace('Basic', 'Bearer')],
  ['something else as well', `${basic(`ivan:${PASSWORD}`)} and more`],
])('stays shut for %s', (_, header) => {
  expect(turnedAway(withHeader(header), { stagingPassword: PASSWORD })).toBe('unauthenticated');
  expect(turnedAway(withHeader(header), { closedPassword: PASSWORD })).toBe('unavailable');
});

it('opens a closed test site only for its second password', () => {
  const passwords = { stagingPassword: PASSWORD, closedPassword: `${PASSWORD}2` };
  expect(turnedAway(withHeader(basic(`ivan:${PASSWORD}`)), passwords)).toBe('unavailable');
  expect(turnedAway(withHeader(basic(`ivan:${PASSWORD}2`)), passwords)).toBeUndefined();
});
