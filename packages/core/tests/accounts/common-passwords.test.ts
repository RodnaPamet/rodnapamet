import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { PASSWORD_LENGTH, isGuessable } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { refuseEasy } from '../../src/accounts/password.ts';
import { PASSWORD } from './tools.ts';

/** No address, because a part of it would refuse some of them as well. */
const NOBODY = '';
const FILE = createRequire(import.meta.url).resolve('../../data/common-passwords.json');
const LIST = (JSON.parse(readFileSync(FILE, 'utf8')) as string).split(' ');

describe('the list of common passwords', () => {
  it('has five thousand that nothing else would refuse', () => {
    expect(new Set(LIST).size).toBe(5000);
    expect(LIST.filter((word) => word.length < PASSWORD_LENGTH.min)).toEqual([]);
    expect(LIST.filter((word) => isGuessable(word, NOBODY))).toEqual([]);
  });

  it('refuses each of them, also in capitals, and no other', () => {
    const refused = (password: string) => {
      try {
        refuseEasy(password, NOBODY);
        return false;
      } catch {
        return true;
      }
    };
    expect(LIST.filter((word) => !refused(word) || !refused(word.toUpperCase()))).toEqual([]);
    expect(refused(PASSWORD)).toBe(false);
  });
});
