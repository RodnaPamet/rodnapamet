import { may } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { mustBeAllowed } from '../src/policies/allowed.ts';
import { office } from './data-requests/tools.ts';

describe('what our team may do', () => {
  it('is asked of the rights that they have at that moment', async () => {
    const { admin, database, clock } = await office();
    const signedIn = await (await admin())();
    const answer = () =>
      database.withSystem('Test', (tx) =>
        mustBeAllowed(tx, signedIn, clock.now(), (who) => may(who, 'answer_request')),
      );

    await expect(answer()).resolves.toBeUndefined();
    await database.admin.query('DELETE FROM session');
    await expect(answer()).rejects.toMatchObject({ code: 'forbidden' });
  });
});
