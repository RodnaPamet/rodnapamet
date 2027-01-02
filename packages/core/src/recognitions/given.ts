import {
  Refusal,
  type OwnRecognitions,
  type Recognitions,
  type RecognitionsWish,
  type RecognitionWish,
  RECOGNITIONS_AT_ONCE,
} from '@rodnapamet/contracts';
import { lockItem, type SignedIn, type SystemTransaction } from '@rodnapamet/db';
import { dayInBulgaria, MOST_RECOGNISED, wrongOfRecognised } from '@rodnapamet/domain';
import { refusal } from '../archive/refusal.ts';
import { firstOf } from '../corrections/page.ts';
import { tell } from '../notifications/tell.ts';
import { holdContributor } from '../reviews/item.ts';
import type { StaffTools } from '../staff.ts';

type Tools = Pick<StaffTools, 'clock'> & {
  readonly database: Pick<StaffTools['database'], 'withSystem'>;
};

/** Everything that somebody says about whom they recognise. */
export const SAID = {
  ...{ id: true, name: true, bornIn: true, diedIn: true, x: true, y: true, knownFrom: true },
} as const;

/** The first picture of a photograph or an album that everybody can see. The others have no places for people. */
const findPicture = (tx: SystemTransaction, itemId: string) =>
  tx.archiveFile.findFirst({
    where: {
      ...{ itemId, state: 'ready' },
      item: { state: 'published', kind: { in: ['photo', 'album'] } },
    },
    orderBy: { position: 'asc' },
    select: { id: true, memberId: true },
  });

/**
 * Keeps whom a member recognises. Nobody reads it but whoever has brought the picture, and if that is the same member,
 * our team is next.
 */
export const recogniseSomebody = (
  { member }: SignedIn,
  item: string,
  { id, name, bornIn, diedIn, x, y, knownFrom }: RecognitionWish,
  { database, clock }: Tools,
): Promise<void> =>
  database.withSystem('Keep whom a member recognises in a picture', async (tx) => {
    const now = clock.now();
    const wrong = wrongOfRecognised({ bornIn, diedIn }, dayInBulgaria(now));
    if (wrong.length > 0) throw refusal(wrong);
    await holdContributor(tx, item);
    await lockItem(tx, item);
    const file = await findPicture(tx, item);
    if (!file) throw new Refusal('not_found');

    const said = { name, bornIn, diedIn, x, y, knownFrom };
    const sent = await tx.recognition.findUnique({
      where: { id },
      select: { ...SAID, fileId: true, memberId: true },
    });
    // The answer got lost, and the same words come again.
    if (sent) {
      const isSame = sent.memberId === member.id && sent.fileId === file.id && sent.name === name;
      if (!isSame) throw new Refusal('conflict');
      return;
    }
    const [inItem, altogether] = [
      await tx.recognition.count({ where: { memberId: member.id, file: { itemId: item } } }),
      await tx.recognition.count({ where: { memberId: member.id } }),
    ];
    if (inItem >= MOST_RECOGNISED.inItem || altogether >= MOST_RECOGNISED.altogether)
      throw new Refusal('rate_limited');

    const isOwn = file.memberId === member.id;
    await tx.recognition.createMany({
      data: {
        ...{ id, fileId: file.id, memberId: member.id, ...said },
        ...{ sentAt: now, agreedAt: isOwn ? now : null },
      },
    });
    if (isOwn) return;
    const news = { kind: 'person_recognised', about: { itemId: item } } as const;
    await tell(tx, { memberId: file.memberId, ...news }, now);
  });

/** Whom a member has recognised in an item, as long as nobody has decided and everybody can see the picture. */
export const listOwnRecognitions = (
  { member }: SignedIn,
  item: string,
  { database }: Tools,
): Promise<OwnRecognitions> =>
  database.withSystem('Show a member whom they have recognised in an item', async (tx) => {
    const file = await findPicture(tx, item);
    if (!file) throw new Refusal('not_found');
    return {
      recognitions: await tx.recognition.findMany({
        where: { memberId: member.id, fileId: file.id },
        orderBy: [{ sentAt: 'asc' }, { id: 'asc' }],
        select: SAID,
        take: MOST_RECOGNISED.inItem,
      }),
    };
  });

export const takeRecognitionBack = (
  { member }: SignedIn,
  { item: itemId, id }: { readonly item: string; readonly id: string },
  { database }: Tools,
): Promise<void> =>
  database.withSystem('Take back whom a member has recognised', async (tx) => {
    const mine = { id, memberId: member.id, file: { itemId } };
    const { count } = await tx.recognition.deleteMany({ where: mine });
    if (count === 0) throw new Refusal('not_found');
  });

/** What waits for the word of whoever has brought the picture. */
const waitingFor = (memberId: string) => ({
  agreedAt: null,
  file: { memberId, item: { state: 'published' as const } },
});

export const listRecognitions = (
  { member }: SignedIn,
  { after }: RecognitionsWish,
  { database }: Tools,
): Promise<Recognitions> =>
  database.withSystem('Show a member whom others recognise in their pictures', async (tx) => {
    const found = await tx.recognition.findMany({
      where: waitingFor(member.id),
      orderBy: { id: 'asc' },
      select: {
        ...SAID,
        file: { select: { item: { select: { id: true, kind: true, title: true } } } },
      },
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: RECOGNITIONS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, RECOGNITIONS_AT_ONCE);
    return { recognitions: shown.map(({ file: { item }, ...said }) => ({ ...said, item })), next };
  });

/** What is right goes on to our team. What is not right goes, and whoever said it hears that. */
export const answerRecognition = (
  { member }: SignedIn,
  { id, isRight }: { readonly id: string; readonly isRight: boolean },
  { database, clock }: Tools,
): Promise<void> =>
  database.withSystem('Keep what a member says about somebody recognised', async (tx) => {
    const now = clock.now();
    const where = { id, ...waitingFor(member.id) };
    const found = await tx.recognition.findFirst({
      where,
      select: { memberId: true, file: { select: { itemId: true } } },
    });
    if (!found) throw new Refusal('not_found');
    const { count } = isRight
      ? await tx.recognition.updateMany({ where, data: { agreedAt: now } })
      : await tx.recognition.deleteMany({ where });
    // Somebody else was faster: whoever said it, or our team.
    if (count === 0) throw new Refusal('not_found');
    if (isRight) return;
    const news = { kind: 'recognition_declined', about: { itemId: found.file.itemId } } as const;
    await tell(tx, { memberId: found.memberId, ...news }, now);
  });
