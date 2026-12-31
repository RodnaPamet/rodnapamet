import { randomBytes } from 'node:crypto';
import {
  memoryFiles,
  memoryPost,
  memoryQuarantine,
  memorySms,
  testConverters,
  testScanner,
  testClock,
} from '@rodnapamet/core/testing';
import type { Tools } from '../src/consumer.ts';

/** The site and its worker have the same one, so that both calculate the same codes. */
const linkSecret = randomBytes(16).toString('hex');

/** Nothing of this leaves the test. */
export function testTools(clock = testClock()): Tools {
  return {
    files: memoryFiles(),
    quarantine: memoryQuarantine(clock),
    scanner: testScanner,
    converters: testConverters,
    post: memoryPost(),
    sms: memorySms(),
    clock,
    teamMailbox: 'team@example.org',
    linkSecret,
    siteUrl: 'https://site.invalid',
  };
}
