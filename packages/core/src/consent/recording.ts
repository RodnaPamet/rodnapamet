import { Refusal } from '@rodnapamet/contracts';
import type { SystemTransaction } from '@rodnapamet/db';
import {
  canAgree,
  purposeFor,
  type ConsentGiven,
  type Member,
  type SpeakerPurpose,
} from '@rodnapamet/domain';
import { hold } from '../accounts/own-account.ts';
import type { Heard } from '../archive/interview.ts';
import { holdDraft } from '../archive/move.ts';
import { refusal } from '../archive/refusal.ts';
import { hashFor, refuseTooMany, writeSlip, writeTap } from './give.ts';
import { codeOf, type SlipTools } from './slip.ts';
import { textOf } from './texts.ts';

/** Somebody agrees that others hear a recording in which they speak, or somebody of their family in their place. */
export interface RecordingWish {
  /** The item with the recording. */
  readonly item: string;
  readonly speaker: string;
  /** The sender chooses it, so that the same request sent twice is one consent. */
  readonly id: string;
  /** What they were asked. If the contributor has changed meanwhile whether the speaker lives, it was the wrong question. */
  readonly purpose: SpeakerPurpose;
  readonly textVersion: number;
  /** They also agree that everybody reads their name and where they are from. They can take this back by itself. */
  readonly named: { readonly id: string; readonly textVersion: number } | null;
  readonly language: 'bg' | 'en';
  /** "tap": the contributor agrees. Otherwise somebody else has said it, or has signed it. */
  readonly way: ConsentGiven;
  /** Where in the recording they say it. */
  readonly heard: Heard | null;
}

/**
 * From which text on a yes is enough. Some interviews are recorded where there is no internet and arrive later, so an
 * older text counts too. The first one about recordings did not say yet that a voice can be recognised.
 */
const SINCE = { recording: 2, named: 1, remembered: 1 } as const;

/**
 * Writes down that a speaker agrees to a recording that is still a draft. Answers with the code for the slip if it is
 * not the contributor who agrees. When they agree once more, the new consent takes the place of the old one.
 */
export async function agreeToRecording(
  { id: memberId }: Member,
  wish: RecordingWish,
  { database, clock, linkSecret }: SlipTools,
): Promise<string | null> {
  const { item, speaker, id, way, named, language, heard } = wish;
  const asked = [
    { id, purpose: wish.purpose, textVersion: wish.textVersion },
    ...(named ? [{ ...named, purpose: 'named' } as const] : []),
  ];
  const wrong = [
    ...asked.flatMap((each, place) =>
      isKnown(each, language) ? [] : [place === 0 ? 'textVersion' : 'named.textVersion'],
    ),
    // The text for somebody who has died speaks of their name already.
    ...(named && wish.purpose === 'remembered' ? ['named'] : []),
  ];
  if (wrong.length > 0) throw refusal(wrong);
  const codeHash = way === 'tap' ? null : await hashFor(id, linkSecret);
  const slip = await database.withSystem('Write down who agrees to a recording', async (tx) => {
    const now = clock.now();
    // Before the item, as everywhere: whoever leaves us takes their consents and their items along.
    if (codeHash === null) await hold(tx, memberId);
    await holdDraft(tx, { id: item, memberId, kind: { in: ['audio'] } }, now);
    await refuseWrong(tx, wish);
    const isNew = (await tx.consent.count({ where: { id } })) === 0;
    const consents = asked.map((consent) => ({ ...consent, thingId: item }));
    if (codeHash === null) {
      for (const consent of consents)
        await writeTap(tx, { ...consent, memberId, language, givenAt: now });
    }
    const made =
      codeHash &&
      (await writeSlip(tx, {
        ...{ id, codeHash, language, phone: null, now, consents },
        ...{ way: way === 'signed' ? way : 'spoken', takenBy: memberId },
      }));
    await refuseTooMany(tx, item);
    if (isNew) {
      await tx.speaker.updateMany({
        where: { id: speaker },
        data: {
          ...{ consentId: id, namedId: named?.id ?? null },
          ...{ heardIn: heard?.file ?? null },
          ...{ heardFrom: heard?.from ?? null, heardTo: heard?.to ?? null },
        },
      });
    }
    return made;
  });
  return slip && codeOf(slip, linkSecret);
}

const isKnown = (
  { purpose, textVersion }: { readonly purpose: keyof typeof SINCE; readonly textVersion: number },
  language: 'bg' | 'en',
): boolean => textVersion >= SINCE[purpose] && textOf(purpose, language, textVersion) !== undefined;

/** Whether this speaker can agree like this, and whether the place where they say it is in the recording. */
async function refuseWrong(
  tx: SystemTransaction,
  { item, speaker, purpose, way, heard }: RecordingWish,
): Promise<void> {
  const told = await tx.speaker.findFirst({
    where: { id: speaker, itemId: item },
    select: { relation: true, mention: { select: { declared: true } } },
  });
  if (!told) throw new Refusal('not_found');
  const who = { relation: told.relation, declared: told.mention.declared };
  const wrong = [
    ...(purposeFor(who) === purpose ? [] : ['purpose']),
    ...(canAgree(who, way, heard !== null) ? [] : ['way']),
    ...(heard === null ? [] : await wrongPlace(tx, item, heard)),
  ];
  if (wrong.length > 0) throw refusal(wrong);
}

async function wrongPlace(
  tx: SystemTransaction,
  itemId: string,
  { file: id, from, to }: Heard,
): Promise<string[]> {
  const file = await tx.archiveFile.findFirst({
    where: { id, itemId },
    select: { seconds: true },
  });
  if (!file) return ['heard.file'];
  // How long it is we know once we have looked at it, and then in whole seconds.
  return from >= to || to > (file.seconds ?? to) + 1 ? ['heard.to'] : [];
}
