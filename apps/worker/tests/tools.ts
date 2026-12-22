import { randomBytes } from 'node:crypto';
import { memoryFiles, memoryPost, memorySms, testClock } from '@rodnapamet/core/testing';
import type { Tools } from '../src/consumer.ts';

/** Nothing of this leaves the test. */
export const testTools = (): Tools => ({
  files: memoryFiles(),
  post: memoryPost(),
  sms: memorySms(),
  clock: testClock(),
  teamMailbox: 'team@example.org',
  linkSecret: randomBytes(16).toString('hex'),
  siteUrl: 'https://site.invalid',
});
