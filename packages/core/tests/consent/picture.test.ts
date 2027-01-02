import { randomBytes, randomUUID } from 'node:crypto';
import { MOST_CONSENTS, type ItemState } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import { beginItem, removeOwnItem, sendItem, tidyArchive } from '../../src/archive/index.ts';
import {
  agree,
  agreeToPicture,
  consentsOf,
  openSlip,
  takeBackByCode,
  takeBackOwn,
  type PictureWish,
} from '../../src/consent/index.ts';
import { archive } from '../archive/tools.ts';

const HOUR = 60 * 60 * 1000;

/** A photograph of Ana on which somebody can be recognised who is alive, and what they say to it. */
async function world() {
  const all = await archive();
  const { ana, begin, clock, database, open } = all;
  const tools = { ...all.tools, linkSecret: randomBytes(16).toString('hex') };
  const item = await begin({ showsLiving: true });
  const wish = (changes: Partial<PictureWish> = {}): PictureWish => ({
    ...{ item, id: randomUUID(), way: 'spoken', textVersion: 1, language: 'bg' },
    ...changes,
  });
  const says = (changes: Partial<PictureWish> = {}, member = ana) =>
    agreeToPicture(member, wish(changes), tools);
  /** Somebody without an account agrees, and gets a slip. */
  const slip = async (changes: Partial<PictureWish> = {}) => (await says(changes)) ?? '';
  const worths = async (id = item) => (await open(id)).consents.map(({ worth }) => worth);
  const send = (id = item) => sendItem(ana, id, tools);
  const later = () => {
    clock.advance(HOUR);
  };
  /** With the code, as on the page for it. */
  const takesBack = async (code: string) => {
    const [consent] = (await openSlip(code, tools)).consents;
    await takeBackByCode({ code, consent: consent?.id ?? '' }, tools);
  };
  const stateOf = async (id = item) => (await all.row(id))?.['state'];
  const events = async () =>
    (
      await database.admin.query<{ name: string }>(
        `SELECT name FROM outbox WHERE name LIKE 'consent%' ORDER BY id`,
      )
    ).rows.map(({ name }) => name);
  return {
    ...{ ...all, tools, item, wish, says, slip, worths, send, later, takesBack, stateOf, events },
  };
}

const MISSING = { code: 'bad_request', details: { fields: ['body.hidden'] } };

describe('whoever can be recognised in a photograph', () => {
  it('is led to it from what they agreed to, as long as everybody can see it', async () => {
    const { ana, item, tools, move, row, says, slip, send } = await world();
    await says({ way: 'tap' });
    const code = await slip();
    const leads = async () => [
      ...(await consentsOf(ana, tools)).map((each) => each.item),
      ...(await openSlip(code, tools)).consents.map((each) => each.item),
    ];
    expect(await leads()).toEqual([null, null]);
    await send();
    await move(item, 'server', 'processing');
    expect(await leads()).toEqual([null, null]);

    await move(item, 'server', 'published');

    const shown = { id: item, title: (await row(item))?.['title'] };
    expect(await leads()).toEqual([shown, shown]);
    await move(item, 'team', 'hidden');
    expect(await leads()).toEqual([null, null]);
  });

  it('agrees by themselves if it is they who bring it', async () => {
    const { ana, item, tools, clock, says, open, send, stateOf } = await world();
    await expect(send()).rejects.toMatchObject(MISSING);
    const id = randomUUID();

    expect(await says({ id, way: 'tap' })).toBeNull();

    const consent = { id, way: 'tap', givenAt: clock.now(), worth: 'stands' };
    expect((await open(item)).consents).toEqual([consent]);
    expect(await consentsOf(ana, tools)).toMatchObject([
      { id, purpose: 'photo', text: bg.consent.photo[0], way: 'tap' },
    ]);
    await send();
    expect(await stateOf()).toBe('uploaded');
  });

  it.each(['spoken', 'signed'] as const)(
    'agrees to whoever brings it (%s), and gets a slip with a code',
    async (way) => {
      const { ana, tools, clock, slip, open, item, send, stateOf, events } = await world();

      const code = await slip({ way });

      const [consent, ...others] = (await openSlip(code, tools)).consents;
      expect(others).toEqual([]);
      expect(consent).toMatchObject({ purpose: 'photo', text: bg.consent.photo[0], way });
      expect((await open(item)).consents).toEqual([
        { id: consent?.id, way, givenAt: clock.now(), worth: 'stands' },
      ]);
      // It is about somebody else, so it is not among those that Ana has given.
      expect(await consentsOf(ana, tools)).toEqual([]);
      await send();
      expect(await stateOf()).toBe('uploaded');
      // Nobody has left a telephone, so no message goes out.
      expect(await events()).toEqual([]);
    },
  );

  it('agrees once, however often the same request comes', async () => {
    const { wish, says, worths } = await world();
    const [spoken, tap] = [wish(), wish({ way: 'tap' })];

    const code = await says(spoken);

    expect(await says(spoken)).toBe(code);
    expect([await says(tap), await says(tap)]).toEqual([null, null]);
    expect(await worths()).toEqual(['stands', 'stands']);
  });

  it.each(['tap', 'signed'] as const)(
    'does not take the place of another consent (%s)',
    async (way) => {
      const { boyan, begin, tools, says, worths } = await world();
      const [id, other] = [randomUUID(), await begin({ showsLiving: true })];
      await says({ id, way, item: other });

      await expect(says({ id, way })).rejects.toMatchObject({ code: 'conflict' });
      const own = await beginItem(boyan, { kind: 'photo' }, tools);
      await expect(says({ id, way, item: own }, boyan)).rejects.toMatchObject({ code: 'conflict' });

      expect(await worths()).toEqual([]);
      expect(await worths(other)).toEqual(['stands']);
    },
  );

  it.each([0, 2])('agrees only to words that we ask today, and not to text %i', async (version) => {
    const { says, worths } = await world();
    for (const way of ['tap', 'spoken'] as const)
      await expect(says({ way, textVersion: version })).rejects.toMatchObject({
        code: 'bad_request',
      });
    expect(await worths()).toEqual([]);
  });

  it('is asked only for a draft of whoever asks, with pictures in it', async () => {
    const { ana, boyan, tools, says, send, later } = await world();
    const recording = await beginItem(ana, { kind: 'audio' }, tools);
    for (const way of ['tap', 'spoken'] as const) {
      const none = { code: 'not_found' };
      await expect(says({ way }, boyan)).rejects.toMatchObject(none);
      await expect(says({ way, item: randomUUID() })).rejects.toMatchObject(none);
      await expect(says({ way, item: recording })).rejects.toMatchObject(none);
    }
    await says();
    await send();
    later();
    for (const way of ['tap', 'spoken'] as const)
      await expect(says({ way })).rejects.toMatchObject({ code: 'conflict' });
  });

  it('may be one of a hundred, and not more', async () => {
    const { ana, item, database, says, worths } = await world();
    await database.admin.query(
      `INSERT INTO consent (id, member_id, purpose, thing_id, text_version, language, way, given_at)
       SELECT gen_random_uuid(), $1, 'photo', $2, 1, 'bg', 'tap', now() FROM generate_series(2, $3)`,
      [ana.id, item, MOST_CONSENTS],
    );
    await says();
    for (const way of ['tap', 'spoken'] as const)
      await expect(says({ way })).rejects.toMatchObject({ code: 'rate_limited' });
    expect(await worths()).toHaveLength(MOST_CONSENTS);
  });
});

describe('a consent to a photograph', () => {
  it('is not one to a picture that is added later', async () => {
    const { begin, says, send, later, worths, plantFile } = await world();
    const album = await begin({ kind: 'album', showsLiving: true });
    const tap = { item: album, way: 'tap' } as const;
    await says(tap);
    later();
    await plantFile(album, 'arrived', 2);

    expect(await worths(album)).toEqual(['overtaken']);
    await expect(send(album)).rejects.toMatchObject(MISSING);

    later();
    await says(tap);
    expect(await worths(album)).toEqual(['overtaken', 'stands']);
    await send(album);
  });

  it('is asked for again from everybody, once one of them has changed their mind', async () => {
    const { slip, says, later, takesBack, worths, send } = await world();
    const code = await slip();
    await says({ way: 'tap' });
    later();

    await takesBack(code);

    expect(await worths()).toEqual(expect.arrayContaining(['ended', 'overtaken']));
    await expect(send()).rejects.toMatchObject(MISSING);
    later();
    await says({ way: 'tap' });
    await send();
  });

  /** How an item comes to where it is, and where it goes from there. */
  const ways: readonly (readonly [readonly ItemState[], ItemState])[] = [
    [['draft'], 'draft'],
    [['uploaded'], 'draft'],
    [['uploaded', 'processing'], 'draft'],
    [['uploaded', 'processing', 'in_review'], 'draft'],
    [['uploaded', 'processing', 'published'], 'hidden'],
    [['uploaded', 'processing', 'published', 'hidden'], 'hidden'],
  ];
  it.each(ways)('that ends takes along what is %s: it is %s then', async (states, end) => {
    const { item, slip, send, move, later, takesBack, stateOf } = await world();
    const code = await slip();
    for (const state of states.filter((name) => name !== 'draft'))
      await (state === 'uploaded' ? send() : move(item, 'server', state));
    later();

    await takesBack(code);

    expect(await stateOf()).toBe(end);
  });

  it('of the member themselves ends in the same way', async () => {
    const { ana, item, tools, says, send, move, later, stateOf } = await world();
    const id = randomUUID();
    await says({ id, way: 'tap' });
    await send();
    await move(item, 'server', 'processing');
    await move(item, 'server', 'published');
    later();

    await takeBackOwn(ana, id, tools);

    expect(await stateOf()).toBe('hidden');
  });

  it('is over with the photograph', async () => {
    const { ana, item, tools, slip, later, events } = await world();
    const code = await slip();
    await removeOwnItem(ana, item, tools);
    later();
    // Whoever has the slip can still take it back, and nothing else happens.
    expect((await openSlip(code, tools)).consents).toHaveLength(1);

    await tidyArchive({ ...tools, quarantine: undefined });

    expect((await openSlip(code, tools)).consents).toEqual([]);
    expect(await events()).toEqual(['consent.withdrawn']);
  });

  it('that is taken back after the photograph has gone changes nothing', async () => {
    const { ana, item, tools, slip, takesBack, stateOf } = await world();
    const code = await slip();
    await removeOwnItem(ana, item, tools);
    await takesBack(code);
    expect(await stateOf()).toBe('removed');
  });
});

it('leaves the archive alone when it is about something else', async () => {
  const { ana, tools, database, published, stateOf } = await world();
  const id = await published();
  await database.admin.query(`UPDATE member SET email = 'ana@example.org' WHERE id = $1`, [ana.id]);
  const news = randomUUID();
  await agree(ana, { id: news, purpose: 'news', textVersion: 1, language: 'bg' }, tools);

  await takeBackOwn(ana, news, tools);

  expect(await stateOf(id)).toBe('published');
});
