import { randomUUID } from 'node:crypto';
import * as api from '@rodnapamet/contracts';
import { plantAreas } from '@rodnapamet/db/testing/planters';
import {
  REPORT_KINDS,
  RETURN_REASONS,
  REVIEW_REASONS,
  SUSPENSION_CAUSES,
  SUSPENSION_GROUNDS,
  type ReviewReason,
} from '@rodnapamet/domain';
import { expect, it } from 'vitest';
import { connect } from './connect.ts';
import { moderator, people, theDatabase } from './people.ts';

/* Step 5.7 is done when each reason goes the whole way: from whoever gives it to whoever has to read it. */

type Facts = Readonly<Partial<Record<'kind' | 'state' | 'rights' | 'edtf' | 'living', string>>>;

/** Boyan, whose items are here, and one of our team who looks at them. */
async function desk() {
  const { ana, boyan } = await people();
  const iva = await moderator(ana);
  await boyan.ask(api.fillInProfile, { body: { name: 'Боян Примеров', bornOn: '1980-05-24' } });
  const { admin } = theDatabase();
  await plantAreas(theDatabase());
  /** An old photograph of something, with one file, unless something else is said. */
  const plant = async (title: string, facts: Facts = {}) => {
    const { kind = 'photo', state = 'in_review', rights = 'own_work' } = facts;
    const { edtf = '1903', living = 'false' } = facts;
    const [item, file] = [randomUUID(), randomUUID()];
    await admin.query(
      `INSERT INTO archive_item (id, member_id, kind, state, title, holder, rights, rights_note, language,
         shows_living, dated, date_edtf, earliest, latest, interview, begun_at, changed_at, sent_at, published_at)
       SELECT $1, id, $2::item_kind, $3, $4, 'contributor', $5, $6, $7, $8, $9, $9, $10, $11, $12,
         now(), now(), now(), now()
       FROM member WHERE email = 'boyan@example.org'`,
      [
        ...[item, kind, state, title, rights, rights === 'permission' ? 'Има писмо.' : null],
        ...[kind === 'audio' ? 'bg' : null, living, edtf, `${edtf}-01-01`, `${edtf}-12-31`],
        kind === 'audio' ? 'talk' : null,
      ],
    );
    const isHeard = kind === 'audio';
    await admin.query(
      `INSERT INTO archive_file (id, item_id, member_id, position, type, size, state, width, height, seconds, wave,
         fingerprint, begun_at, arrived_at, checked_at, touched_at)
       SELECT $1, id, member_id, 1, $3, 9000, 'ready', $4, $5, $6, $7, sha256($8::bytea), now(), now(), now(), now()
       FROM archive_item WHERE id = $2`,
      [
        ...[file, item, isHeard ? 'audio/mpeg' : 'image/jpeg', isHeard ? null : 900],
        ...[isHeard ? null : 600, isHeard ? 60 : null, isHeard ? Buffer.of(0, 255) : null],
        title === 'double' ? 'the same' : item,
      ],
    );
    return { item, file };
  };
  return { ana, boyan, iva, admin, plant };
}

const WORDS = 'Виж го още веднъж, моля.';

it('each reason for a review stands beside what waits for it', async () => {
  const { iva, admin, plant } = await desk();
  const mention = (item: string, bornIn: number) =>
    admin.query(
      `INSERT INTO person_mention (id, item_id, member_id, role, name, declared, declared_by, born_in)
       SELECT gen_random_uuid(), id, member_id, 'shown', 'Примера', 'living', member_id, $2
       FROM archive_item WHERE id = $1`,
      [item, bornIn],
    );
  const EXAMPLES: Readonly<Record<ReviewReason, () => Promise<unknown>>> = {
    new_contributor: () => plant('new_contributor'),
    watched: async () => {
      const { item } = await plant('watched');
      await admin.query('UPDATE archive_item SET watched = true WHERE id = $1', [item]);
    },
    living: () => plant('living', { living: 'true', edtf: '1999' }),
    child: async () => mention((await plant('child', { edtf: '1990' })).item, 1985),
    recording: () => plant('recording', { kind: 'audio' }),
    recent_document: () => plant('recent_document', { kind: 'document', edtf: '1980' }),
    personal_number: async () => {
      const { file } = await plant('personal_number', { kind: 'document' });
      await admin.query(
        "INSERT INTO archive_text (file_id, page, body, hides_number, words) VALUES ($1, 1, '', true, '')",
        [file],
      );
    },
    rights: () => plant('rights', { rights: 'permission' }),
    double: async () => {
      await plant('double', { state: 'published' });
      await plant('double');
    },
  };
  for (const reason of REVIEW_REASONS) await EXAMPLES[reason]();
  const { items } = await iva.ask(api.listReviews, { query: {} });
  const found = new Map(items.map(({ title, reasons }) => [title, reasons]));
  for (const reason of REVIEW_REASONS) expect(found.get(reason), reason).toContain(reason);
});

it('each reason for sending something back reaches whoever brought it', async () => {
  const { boyan, iva, plant } = await desk();
  for (const reason of RETURN_REASONS) {
    const { item } = await plant(reason);
    const params = { id: item };
    await iva.ask(api.takeReview, { params });
    await iva.ask(api.decideReview, {
      params,
      body: { decision: 'send_back', reasons: [reason], words: WORDS },
    });
    const { decision } = await boyan.ask(api.openOwnItem, { params });
    expect(decision, reason).toMatchObject({
      outcome: 'sent_back',
      reasons: [reason],
      words: WORDS,
    });
  }
});

it('each reason for taking something down reaches whoever brought it', async () => {
  const { boyan, iva, plant } = await desk();
  for (const ground of SUSPENSION_GROUNDS) {
    for (const cause of SUSPENSION_CAUSES) {
      const { item } = await plant(`${ground} ${cause}`, { state: 'published' });
      const why = { ground, cause, explanation: 'Чуждо е, а няма разрешение.' };
      await iva.ask(api.takeDownItem, { body: { item, ...why } });
      const { takedowns } = await boyan.ask(api.listTakedowns);
      expect(takedowns.find((one) => one.item === item)).toMatchObject(why);
    }
  }
});

it('each kind of report gets an answer with its reasons', async () => {
  const { iva, plant } = await desk();
  const visitor = connect();
  for (const kind of REPORT_KINDS) {
    const { item } = await plant(kind, { state: 'published' });
    const id = randomUUID();
    const said = { explanation: 'Тук нещо не е наред.', language: 'bg', isTrue: true } as const;
    const { receipt: token } = await visitor.ask(api.sendReport, {
      body: { id, item, kind, ...said },
    });
    const { outcomes, ...opened } = await iva.ask(api.openReport, { params: { id } });
    expect(opened).toMatchObject({ kind, explanation: said.explanation });
    const outcome = outcomes[0] ?? 'unfounded';
    await iva.ask(api.answerReport, { params: { id }, body: { outcome, answer: WORDS } });
    expect(await visitor.ask(api.openReceipt, { body: { token } })).toMatchObject({
      ...{ kind, answers: [{ outcome, text: WORDS }] },
      isHidden: kind === 'alive',
    });
  }
});
