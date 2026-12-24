import * as api from '@rodnapamet/contracts';
import { describe, expect, it } from 'vitest';
import { connect } from './connect.ts';
import { BOYAN, moderator, people, send, worker } from './people.ts';

const WISH = { by: 'email', email: 'boyan.new@example.org', check: 'old_contact' } as const;
const APPROVAL = { check: 'knows_account', knowsObjection: false } as const;

/** Boyan has lost the account, and Iva has begun to give it back. */
async function begun() {
  const { ana, boyan } = await people();
  const iva = await moderator(ana);
  const { member } = await iva.ask(api.findMember, { body: { by: 'email', email: BOYAN } });
  const account = { id: member?.id ?? '' };
  await iva.ask(api.openRecovery, { params: account, body: WISH });
  const { recoveries } = await ana.ask(api.listRecoveries, { query: {} });
  return { ana, iva, boyan, account, recovery: { id: recoveries[0]?.id ?? '' } };
}

describe('a lost account', () => {
  it('is given back by two of our team, after a week', async () => {
    const { ana, iva, account, recovery } = await begun();
    await ana.ask(api.approveRecovery, { params: recovery, body: APPROVAL });
    expect(await iva.ask(api.listRecoveries, { query: {} })).toMatchObject({
      recoveries: [
        {
          member: account.id,
          state: 'waiting',
          opened: { by: { name: 'Ива Примерова' }, check: 'old_contact' },
          approved: { by: { name: 'Ана Примерова' }, check: 'knows_account' },
        },
      ],
    });
    const finish = () => iva.ask(api.finishRecovery, { params: recovery });
    await expect(finish()).rejects.toMatchObject({ code: 'conflict' });

    await worker().tools.database.admin.query(
      `UPDATE account_recovery
       SET opened_at = opened_at - interval '8 days', approved_at = approved_at - interval '8 days'`,
    );
    await finish();
    const ended = await ana.ask(api.listRecoveries, { query: { ended: 'yes' } });
    expect(ended.recoveries).toMatchObject([{ id: recovery.id, state: 'finished' }]);
    const wish = { by: 'email', email: WISH.email } as const;
    expect(await ana.ask(api.findMember, { body: wish })).toMatchObject({ member: account });
  });

  it('stays as it was when our team leaves it', async () => {
    const { iva, boyan, recovery } = await begun();
    await iva.ask(api.dropRecovery, { params: recovery });
    await expect(iva.ask(api.dropRecovery, { params: recovery })).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await boyan.ask(api.getAccount)).toMatchObject({ email: BOYAN });
  });
});

describe('nobody gives an account back', () => {
  it('who does not belong to our team', async () => {
    const { boyan, account, recovery } = await begun();
    const params = recovery;
    for (const [caller, code] of [
      [connect(), 'unauthenticated'],
      [boyan, 'forbidden'],
    ] as const) {
      const refused = [
        caller.ask(api.listRecoveries, { query: {} }),
        caller.ask(api.openRecovery, { params: account, body: WISH }),
        caller.ask(api.approveRecovery, { params, body: APPROVAL }),
        caller.ask(api.finishRecovery, { params }),
        caller.ask(api.dropRecovery, { params }),
      ];
      await Promise.all(refused.map((each) => expect(each).rejects.toMatchObject({ code })));
    }
  });

  it('without saying where it shall go, and how they know whose it is', async () => {
    const { ana, account, recovery } = await begun();
    for (const body of [
      {},
      { by: 'email', email: WISH.email },
      { ...WISH, check: 'friend' },
      { ...WISH, by: 'id', id: account.id },
      { ...WISH, by: 'phone', phone: '02 123 45' },
    ]) {
      const path = `members/${account.id}/recoveries`;
      expect((await send(ana, 'POST', path, body)).status).toBe(400);
    }
    // To agree after a no without knowing of it would be a mistake, so nobody leaves that out.
    const path = `recoveries/${recovery.id}/approval`;
    expect((await send(ana, 'POST', path, { check: 'seen' })).status).toBe(400);
  });
});
