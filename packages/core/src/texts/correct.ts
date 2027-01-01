import { randomUUID } from 'node:crypto';
import { Refusal, type OpenedText, type TextAnswer, type TextWish } from '@rodnapamet/contracts';
import { countPages, standingNow, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { MOST_WAITING_CORRECTIONS, strayTimeIn, textChanges } from '@rodnapamet/domain';
import type { PageOfItem } from '../archive/published.ts';
import type { StaffTools } from '../staff.ts';
import {
  changesIn,
  holdPage,
  mayDecideOn,
  merged,
  mustFindPage,
  mustHaveText,
  rewriteText,
  takesEffect,
  textAt,
  type PageOfFile,
  type TextVersion,
} from './page.ts';

type Tools = Pick<StaffTools, 'clock'> & {
  readonly database: Pick<StaffTools['database'], 'withSystem'>;
};

/** Who asks for a page always gets a size, so a recording has one as well. */
const NO_PICTURE = { width: 1, height: 1 } as const;

/** The text of a page for a member who wants to correct it, with what became of their last correction. */
export const openText = (
  who: SignedIn,
  asked: PageOfItem,
  { database, clock }: Tools,
): Promise<OpenedText> =>
  database.withSystem('Show a member the text of a page that they want to correct', async (tx) => {
    const now = clock.now();
    const page = await mustFindPage(tx, asked);
    const text = await mustHaveText(tx, page);
    const standing = await standingNow(tx, who, now);
    const { language, size, sound } = page;
    return {
      item: { ...page.item, language, pages: await countPages(tx, asked.item) },
      ...{ number: asked.number, size: size ?? NO_PICTURE, sound },
      ...{ version: text.number, text: text.body, isChecked: text.isChecked },
      takesEffect: await takesEffect(tx, standing, page, now),
      canDecide: mayDecideOn(standing, page.settlements),
      own: await lastOf(tx, who, page, text),
    };
  });

async function lastOf(
  tx: SystemTransaction,
  { member: { id: memberId } }: SignedIn,
  { file: fileId, page }: PageOfFile,
  text: TextVersion,
): Promise<OpenedText['own']> {
  const last = await tx.textCorrection.findFirst({
    where: { memberId, fileId, page },
    orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
  });
  if (!last) return null;
  const { state, sentAt, reason } = last;
  const wanted =
    state === 'waiting' ? await withCorrection(tx, { file: fileId, page }, text, last) : undefined;
  return { state, sentAt: sentAt.toISOString(), reason, text: wanted?.body ?? null };
}

/** The text with a correction, whatever else has changed since it was written. Undefined if that does not go together. */
export async function withCorrection(
  tx: SystemTransaction,
  at: PageOfFile,
  current: TextVersion,
  { version, changes, isWhole }: { version: number; changes: unknown; isWhole: boolean },
): Promise<{ readonly body: string; readonly isChecked: boolean } | undefined> {
  const seen = version === current.number ? current : await textAt(tx, at, version);
  if (!seen) return undefined;
  const others = textChanges(seen.body, current.body);
  const body = merged(seen.body, others, changesIn(changes));
  if (body === undefined) return undefined;
  // Whoever has compared the whole page has not seen what somebody else wrote there in the meantime.
  return { body, isChecked: current.isChecked || (isWhole && others.length === 0) };
}

/**
 * Corrects the text of a page. What a member sends whom we do not know yet waits until somebody has read it. Of a
 * page a member has one correction that waits, and the next one takes its place.
 */
export const correctText = (
  who: SignedIn,
  asked: PageOfItem,
  { version, text, isWhole }: TextWish,
  { database, clock }: Tools,
): Promise<TextAnswer> =>
  database.withSystem('Correct the text of a page', async (tx) => {
    const now = clock.now();
    const page = await holdPage(tx, asked);
    const current = await mustHaveText(tx, page);
    const seen = await textAt(tx, page, version);
    if (!seen) throw new Refusal('conflict');
    const wish = { version, isWhole, changes: textChanges(seen.body, text) };
    const next = await withCorrection(tx, page, current, wish);
    if (!next) throw new Refusal('conflict');
    const changes = textChanges(current.body, next.body);
    const isSame = changes.length === 0 && next.isChecked === current.isChecked;
    if (isSame || (page.sound && strayTimeIn(next.body, page.sound)))
      throw new Refusal('bad_request', { fields: ['body.text'] });

    const { member } = who;
    const at = { memberId: member.id, fileId: page.file, page: page.page };
    const correction = {
      ...{ id: randomUUID(), ...at, sentAt: now },
      ...{ version: current.number, changes: [...changes] as object[] },
      // About the version of now, from here on.
      isWhole: next.isChecked && !current.isChecked,
    };
    await tx.textCorrection.deleteMany({ where: { ...at, state: 'waiting' } });
    if (await takesEffect(tx, await standingNow(tx, who, now), page, now)) {
      const became = await rewriteText(tx, page, current, { ...next, now });
      const decided = { state: 'accepted', decidedAt: now, decidedBy: member.id, became } as const;
      await tx.textCorrection.createMany({ data: { ...correction, ...decided } });
      return { state: 'accepted' };
    }
    const waiting = await tx.textCorrection.count({
      where: { memberId: member.id, state: 'waiting' },
    });
    if (waiting >= MOST_WAITING_CORRECTIONS) throw new Refusal('rate_limited');
    await tx.textCorrection.createMany({ data: correction });
    return { state: 'waiting' };
  });
