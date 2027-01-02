import { randomBytes, randomUUID } from 'node:crypto';
import { GIVER_DAYS, GIVERS_AT_ONCE } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { removeOwnItem, sendItem, tidyArchive } from '../../src/archive/index.ts';
import {
  addGiver,
  consentsOf,
  openSlip,
  takeBackByCode,
  type GiverWish,
} from '../../src/consent/index.ts';
import { archive } from '../archive/tools.ts';
import { happened } from '../notifications/happened.ts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const WRONG = { code: 'bad_request', details: { fields: ['body.giver'] } };

/** Ana helps people who have no account, and they give her their old photographs. */
async function world() {
  const all = await archive();
  const { ana, clock, open, keep, move } = all;
  const tools = { ...all.tools, linkSecret: randomBytes(16).toString('hex') };
  const wish = (changes: Partial<GiverWish> = {}): GiverWish => ({
    ...{ id: randomUUID(), way: 'spoken', textVersion: 1, language: 'bg' },
    ...changes,
  });
  /** Somebody agrees, and gets a slip. */
  const gives = async (member = ana) => {
    const giver = wish();
    return { id: giver.id, code: await addGiver(member, giver, tools) };
  };
  const takesBack = async ({ id, code }: { id: string; code: string }) => {
    clock.advance(HOUR);
    await takeBackByCode({ code, consent: id }, tools);
  };
  const send = (id: string) => sendItem(ana, id, tools);
  const tidy = () => tidyArchive({ ...tools, quarantine: undefined });
  const stateOf = async (id: string) => (await all.row(id))?.['state'];
  const giversOf = async (id: string) => (await open(id)).givers.map((giver) => giver.id);
  /** An item that everybody can see. */
  const publish = async (id: string) => {
    await send(id);
    await move(id, 'server', 'processing');
    await move(id, 'server', 'published');
  };
  return {
    ...{ ...all, keep, tools, wish, gives, takesBack },
    ...{ send, tidy, stateOf, giversOf, publish },
  };
}

describe('whoever gives something to a member for the archive', () => {
  it('agrees once to all that they give, and gets a slip with a code', async () => {
    const { ana, clock, tools, gives, begin, open, send, stateOf } = await world();

    const giver = await gives();

    const [consent, ...others] = (await openSlip(giver.code, tools)).consents;
    expect(others).toEqual([]);
    // Older apps know no other word for it, and the text says the rest.
    expect(consent).toMatchObject({ id: giver.id, purpose: 'photo', text: bg.consent.lent[0] });
    expect(await consentsOf(ana, tools)).toEqual([]);
    for (const id of [await begin({ giver: giver.id }), await begin({ giver: giver.id })]) {
      expect(await open(id)).toMatchObject({
        giver: giver.id,
        givers: [{ id: giver.id, way: 'spoken', givenAt: clock.now() }],
      });
      await send(id);
      expect(await stateOf(id)).toBe('uploaded');
    }
  });

  it('agrees once, however often the same request comes', async () => {
    const { ana, boyan, tools, wish, begin, giversOf } = await world();
    const asked = wish();
    const code = await addGiver(ana, asked, tools);
    expect(await addGiver(ana, asked, tools)).toBe(code);
    await expect(addGiver(boyan, asked, tools)).rejects.toMatchObject({ code: 'conflict' });
    expect(await giversOf(await begin())).toEqual([asked.id]);
  });

  it.each([0, 2])('agrees only to words that we ask today, and not to text %i', async (version) => {
    const { ana, tools, wish } = await world();
    const other = addGiver(ana, wish({ textVersion: version }), tools);
    await expect(other).rejects.toMatchObject({ code: 'bad_request' });
  });

  it('is known only to the member to whom they give it', async () => {
    const { boyan, gives, begin, giversOf, keep, open } = await world();
    const [giver, other] = [await gives(), await gives(boyan)];
    const id = await begin({ giver: giver.id });

    for (const unknown of [other.id, randomUUID()])
      await expect(keep(id, { giver: unknown })).rejects.toMatchObject(WRONG);

    expect(await giversOf(id)).toEqual([giver.id]);
    expect((await open(id)).giver).toBe(giver.id);
  });

  it('stays the giver until the member says something else', async () => {
    const { gives, begin, keep, open } = await world();
    const giver = await gives();
    const id = await begin({ giver: giver.id });
    await keep(id, { title: 'Друго' });
    expect((await open(id)).giver).toBe(giver.id);
    await keep(id, { giver: null });
    expect((await open(id)).giver).toBeNull();
  });

  it('is named among the last ones, and always for what they have given', async () => {
    const { clock, gives, begin, giversOf } = await world();
    const first = await gives();
    const id = await begin({ giver: first.id });
    const later: string[] = [];
    for (let made = 0; made < GIVERS_AT_ONCE; made += 1) {
      clock.advance(HOUR);
      later.unshift((await gives()).id);
    }
    expect(await giversOf(id)).toEqual([...later, first.id]);
    expect(await giversOf(await begin())).toEqual(later);
  });

  it('is asked again after some months, but what they have given stays', async () => {
    const { clock, gives, begin, keep, giversOf, send } = await world();
    const giver = await gives();
    const id = await begin({ giver: giver.id });
    clock.advance(GIVER_DAYS * DAY + 1);
    const other = await begin();

    expect(await giversOf(other)).toEqual([]);
    await expect(keep(other, { giver: giver.id })).rejects.toMatchObject(WRONG);
    await keep(id, { giver: giver.id });
    await send(id);
  });
});

describe('whoever changes their mind about what they have given', () => {
  it('takes back all of it at once, and nothing else', async () => {
    const { gives, begin, publish, send, stateOf, takesBack, row, ana, database } = await world();
    const [giver, other] = [await gives(), await gives()];
    const [draft, sent, shown, own, others] = [
      await begin({ giver: giver.id }),
      await begin({ giver: giver.id }),
      await begin({ giver: giver.id }),
      await begin(),
      await begin({ giver: other.id }),
    ];
    await send(sent);
    for (const id of [shown, own, others]) await publish(id);

    await takesBack(giver);

    const states = await Promise.all([draft, sent, shown, own, others].map((id) => stateOf(id)));
    expect(states).toEqual(['draft', 'draft', 'hidden', 'published', 'published']);
    // Our team looks at it before it can come back.
    expect((await row(sent))?.['watched']).toBe(true);
    expect((await row(own))?.['watched']).toBe(false);
    // The draft was nowhere to be seen, so nothing has happened to it.
    const told = [sent, shown].map((id) => `item_hidden ${ana.id} ${id}`);
    expect((await happened(database)).sort()).toEqual(told.sort());
  });

  it('is no longer a giver, and their photographs cannot be sent', async () => {
    const { gives, begin, keep, open, send, takesBack, stateOf } = await world();
    const giver = await gives();
    const id = await begin({ giver: giver.id });
    await takesBack(giver);

    expect(await open(id)).toMatchObject({ giver: giver.id, givers: [] });
    await expect(send(id)).rejects.toMatchObject(WRONG);
    await expect(keep(await begin(), { giver: giver.id })).rejects.toMatchObject(WRONG);
    // The rest of the draft can still be written, and somebody else can stand behind it.
    await keep(id, { giver: giver.id, title: 'Друго' });
    const again = await gives();
    await keep(id, { giver: again.id });
    await send(id);
    expect(await stateOf(id)).toBe('uploaded');
  });

  it('is over with what they have given', async () => {
    const { ana, clock, tools, gives, begin, tidy, takesBack } = await world();
    const [giver, unused] = [await gives(), await gives()];
    const id = await begin({ giver: giver.id });
    const consentsOn = async ({ code }: { code: string }) =>
      (await openSlip(code, tools)).consents.length;
    clock.advance(GIVER_DAYS * DAY - 1);
    await tidy();
    expect([await consentsOn(giver), await consentsOn(unused)]).toEqual([1, 1]);

    clock.advance(DAY);
    await tidy();
    expect([await consentsOn(giver), await consentsOn(unused)]).toEqual([1, 0]);

    await removeOwnItem(ana, id, tools);
    await takesBack(giver);
    expect(await consentsOn(giver)).toBe(0);
  });
});
