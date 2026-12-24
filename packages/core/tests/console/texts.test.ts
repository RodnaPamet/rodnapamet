import { OPENING_PURPOSES, ROLES, SUSPENSION_CAUSES, SUSPENSION_GROUNDS } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { wordsOfRecord } from '../../src/console/texts.ts';

describe('the words for the record', () => {
  it.each(['bg', 'en'] as const)('name everything that can stand in it (%s)', (language) => {
    const { actions, purposes, roles, grounds, causes } = wordsOfRecord(language);
    expect(actions.member_opened).toBeTruthy();
    expect(Object.keys(purposes).sort()).toEqual([...OPENING_PURPOSES].sort());
    expect(Object.keys(roles).sort()).toEqual([...ROLES].sort());
    expect(Object.keys(grounds).sort()).toEqual([...SUSPENSION_GROUNDS].sort());
    expect(Object.keys(causes).sort()).toEqual([...SUSPENSION_CAUSES].sort());
  });
});
