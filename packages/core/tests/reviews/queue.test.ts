import { randomUUID } from 'node:crypto';
import { REVIEWS_AT_ONCE } from '@rodnapamet/contracts';
import { HOURS_TO_REVIEW } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import { mayReview } from '../../src/reviews/item.ts';
import { HOUR } from '../accounts/tools.ts';
import { BELITSA, DONKA, TRYAVNA } from '../archive/tools.ts';
import { makeSteward } from '../stewards/tools.ts';
import { reviews } from './tools.ts';

const DAY = 24 * HOUR;
const NOBODY = { age: 'grown', suspended: false, roles: [], stewardOf: [] } as const;

describe('what waits for a review', () => {
  it('is shown to our team, the longest first', async () => {
    const { waiting, take, list, iva, ana, clock } = await reviews();
    const first = await waiting({ rights: 'own_work', mentions: [DONKA] });
    const sentAt = clock.now();
    clock.advance(HOUR);
    const second = await waiting({ title: 'Сватба', settlements: [], showsLiving: true });
    const until = await take(ana, second);

    expect(await list(iva)).toEqual({
      items: [
        {
          ...{ id: first, kind: 'photo', title: 'Жътва край реката' },
          sentAt: sentAt.toISOString(),
          places: [{ id: BELITSA, name: 'Белица', kind: 'village', municipality: 'Трявна' }],
          ...{ reasons: ['new_contributor'], notBefore: null, hiddenAt: null, taken: null },
        },
        {
          ...{ id: second, kind: 'photo', title: 'Сватба' },
          sentAt: clock.now().toISOString(),
          ...{ places: [], reasons: ['new_contributor', 'living', 'rights'], notBefore: null },
          hiddenAt: null,
          taken: { until: until.toISOString(), isYours: false },
        },
      ],
      next: null,
    });
    expect((await list(ana)).items[1]?.taken?.isYours).toBe(true);
    clock.advance(HOURS_TO_REVIEW * HOUR);
    expect((await list(iva)).items[1]?.taken).toBeNull();
  });

  it('comes in parts', async () => {
    const { waiting, list, iva, database, clock } = await reviews();
    const id = await waiting();
    await database.admin.query(
      `INSERT INTO archive_item
       SELECT (jsonb_populate_record(item, jsonb_build_object('id', gen_random_uuid(),
         'sent_at', item.sent_at + n * interval '1 minute', 'changed_at', item.changed_at + n * interval '1 minute'))).*
       FROM archive_item item, generate_series(1, $2::int) n WHERE id = $1`,
      [id, REVIEWS_AT_ONCE],
    );
    clock.advance(DAY);
    const { items, next } = await list(iva);
    expect([items.length, items[0]?.id, next]).toEqual([REVIEWS_AT_ONCE, id, items.at(-1)?.id]);
    const rest = await list(iva, next ?? undefined);
    expect([rest.items.length, rest.next]).toEqual([1, null]);
    expect(items.map((item) => item.id)).not.toContain(rest.items[0]?.id);
  });

  it('leaves out what somebody has brought themselves, and the settlements that they look after', async () => {
    const { shelf, staff, send, waiting, list, iva, ana } = await reviews();
    const { member } = await iva.now();
    await makeSteward(await ana.now(), member, TRYAVNA, staff.tools);
    const own = await shelf.begin();
    await staff.database.admin.query('UPDATE archive_item SET member_id = $2 WHERE id = $1', [
      own,
      iva.id,
    ]);
    await send(own, member);
    const theirs = await waiting();
    const near = await waiting({ settlements: [BELITSA, TRYAVNA] });
    const nowhere = await waiting({ settlements: [] });

    const ids = async (who: typeof iva) => (await list(who)).items.map(({ id }) => id).toSorted();
    expect(await ids(iva)).toEqual([theirs, nowhere].toSorted());
    expect(await ids(ana)).toEqual([own, theirs, near, nowhere].toSorted());
  });

  it('is nothing for everybody else', async () => {
    const { list, boyan, ana, staff } = await reviews();
    await expect(list(boyan)).rejects.toMatchObject({ code: 'forbidden' });
    await staff.addApp(boyan.session);
    await makeSteward(await ana.now(), (await boyan.now()).member, BELITSA, staff.tools);
    await expect(list(boyan)).rejects.toMatchObject({ code: 'forbidden' });
  });
});

it('somebody reviews an item only if they may do it for each of its settlements', () => {
  const [me, other] = [randomUUID(), randomUUID()];
  const moderator = { ...NOBODY, roles: ['moderator'], stewardOf: [TRYAVNA] } as const;
  const of = (...settlements: string[]) => ({ memberId: other, settlements });
  expect(mayReview(moderator, me, of())).toBe(true);
  expect(mayReview(moderator, me, of(BELITSA))).toBe(true);
  expect(mayReview(moderator, me, of(BELITSA, TRYAVNA))).toBe(false);
  expect(mayReview(moderator, me, { ...of(), memberId: me })).toBe(false);
  expect(mayReview(moderator, me, undefined)).toBe(true);
  expect(mayReview(NOBODY, me, undefined)).toBe(false);
  expect(mayReview(undefined, me, of())).toBe(false);
});
