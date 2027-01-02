import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { bring } from './connect.ts';
import { moderator, people, theDatabase } from './people.ts';

type Caller = Awaited<ReturnType<typeof people>>['boyan'];

let [boyan, iva]: [Caller?, Caller?] = [];
let item: string;
let file: string;

/** Boyan has sent a recording of ten minutes, and the worker has looked at it. */
beforeEach(async () => {
  const team = await people();
  ({ boyan } = team);
  iva = await moderator(team.ana);
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1980-05-24' } });
  [item, file] = [randomUUID(), randomUUID()];
  const { admin } = theDatabase();
  await admin.query(
    `INSERT INTO archive_item (id, member_id, kind, state, title, holder, rights, language, shows_living,
       interview, story, begun_at, changed_at, sent_at)
     SELECT $1, id, 'audio', 'in_review', 'Как се копае кладенец', 'contributor', 'own_work', 'bg', false,
       'story', 'custom', now(), now(), now()
     FROM member WHERE email = 'boyan@example.org'`,
    [item],
  );
  await admin.query(
    `INSERT INTO archive_file (id, item_id, member_id, position, type, size, state, seconds, wave,
       fingerprint, transcript, begun_at, arrived_at, checked_at, touched_at)
     SELECT $1, id, member_id, 1, 'audio/mpeg', 9000000, 'ready', 600, '\\x0028ff', sha256('a well'),
       '0:01 Първо се търси вода.', now(), now(), now(), now()
     FROM archive_item WHERE id = $2`,
    [file, item],
  );
  await admin.query(
    `INSERT INTO archive_text (file_id, page, body, hides_number, words)
     VALUES ($1, 1, '0:01 Първо се търси вода.', false, '')`,
    [file],
  );
});

const members = () => {
  if (!boyan || !iva) throw new Error('Nobody has joined.');
  return { boyan, iva, params: { id: item } };
};

describe('reviewing', () => {
  it('takes what waits, and says all that there is to know about it', async () => {
    const { iva: reviewer, params } = members();
    const waiting = await reviewer.ask(api.listReviews, { query: {} });
    expect(waiting).toMatchObject({
      items: [{ id: item, title: 'Как се копае кладенец', kind: 'audio' }],
      next: null,
    });

    const { until } = await reviewer.ask(api.takeReview, { params });
    const opened = await reviewer.ask(api.openReview, { params });
    expect(opened).toMatchObject({ until, decisions: [], consents: [] });
    expect(opened.reasons).toContain('recording');
    expect(opened.checks).toEqual(expect.arrayContaining(['words', 'sound', 'consent']));
    expect(
      await reviewer.ask(api.readReviewedPage, { params: { id: item, file, page: '1' } }),
    ).toMatchObject({ text: '0:01 Първо се търси вода.' });

    await reviewer.ask(api.giveBackReview, { params });
    await expect(reviewer.ask(api.openReview, { params })).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('leads to a copy of the file, and only whoever has taken the item', async () => {
    const { iva: reviewer, boyan: contributor, params } = members();
    await reviewer.ask(api.takeReview, { params });
    const look = (who: Caller) =>
      bring(
        new Request(`https://example.test/api/v1/staff/reviews/${item}/files/${file}/views/whole`, {
          headers: { cookie: who.cookies() },
        }),
      );

    const { status, headers } = await look(reviewer);
    expect(status).toBe(307);
    expect(headers.get('location')).toContain(`/copies/${file}/`);
    expect(headers.get('cache-control')).toBe('no-store');
    expect((await look(contributor)).status).toBe(403);
  });

  it('sends it back with reasons that the contributor reads', async () => {
    const { iva: reviewer, boyan: contributor, params } = members();
    const words = 'Кажи ни, моля, кой говори в записа.';
    await reviewer.ask(api.takeReview, { params });
    await reviewer.ask(api.decideReview, {
      params,
      body: { decision: 'send_back', reasons: ['facts_unclear'], words },
    });

    const { state, decision } = await contributor.ask(api.openOwnItem, { params });
    expect(state).toBe('draft');
    expect(decision).toEqual({
      ...{ outcome: 'sent_back', reasons: ['facts_unclear'], words },
      decidedAt: expect.stringMatching(/^\d{4}-.*Z$/u) as string,
    });
  });

  it('mutes a moment of it, and its contributor reads when and why', async () => {
    const { iva: reviewer, boyan: contributor, params } = members();
    const { ask } = reviewer;
    await ask(api.takeReview, { params });
    const cover = (file: string) =>
      ask(api.coverInReview, {
        params,
        body: {
          hidden: [],
          muted: [{ file, moments: [{ from: 1, to: 9 }] }],
          reason: 'personal_number',
        },
      });
    await expect(cover(item)).rejects.toMatchObject({ code: 'bad_request' });
    await cover(file);

    const covered = {
      at: expect.stringMatching(/^\d{4}-.*Z$/u) as string,
      reasons: ['personal_number'],
    };
    expect(await ask(api.openReview, { params })).toMatchObject({ covered, isInWork: true });
    expect(await contributor.ask(api.openOwnItem, { params })).toMatchObject({
      covered,
      state: 'in_review',
    });
  });

  it('publishes nothing that nobody has looked at', async () => {
    const { iva: reviewer, params } = members();
    await reviewer.ask(api.takeReview, { params });
    await expect(
      reviewer.ask(api.decideReview, { params, body: { decision: 'publish', checked: ['words'] } }),
    ).rejects.toMatchObject({ code: 'bad_request', details: { fields: ['body.checked'] } });
  });

  it('takes down what should not be there, and whoever has brought it reads why', async () => {
    const { iva: reviewer, boyan: contributor, params } = members();
    const why = { ground: 'rules', cause: 'team', explanation: 'В записа се чува чужд разговор.' };
    const body = { item, ...why } as api.TakedownWish;
    await expect(contributor.ask(api.takeDownItem, { body })).rejects.toMatchObject({
      code: 'forbidden',
    });
    await reviewer.ask(api.takeDownItem, { body });

    const { takedowns } = await contributor.ask(api.listTakedowns);
    const takenDownAt = expect.stringMatching(/^\d{4}-.*Z$/u) as string;
    expect(takedowns).toEqual([
      {
        ...{ item, kind: 'audio', title: 'Как се копае кладенец', removedAt: null },
        ...{ sentAt: takenDownAt, takenDownAt, ...why },
      },
    ]);
    expect((await reviewer.ask(api.listReviews, { query: {} })).items).toEqual([]);
    const hidden = await reviewer.ask(api.listReviews, { query: { which: 'hidden' } });
    expect(hidden.items).toMatchObject([{ id: item, hiddenAt: takenDownAt }]);

    await reviewer.ask(api.takeReview, { params });
    expect(await reviewer.ask(api.openReview, { params })).toMatchObject({
      hiddenAt: takenDownAt,
      takedown: { takenDownAt: takedowns[0]?.takenDownAt, isYours: true, ...why },
    });
    await expect(
      reviewer.ask(api.decideReview, { params, body: { decision: 'remove' } }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
});
