import { randomUUID } from 'node:crypto';
import {
  CORRECTIONS_AT_ONCE,
  Refusal,
  type CorrectionsWish,
  type CorrectionWish,
  type OpenedPlacePage,
  type OwnCorrections,
} from '@rodnapamet/contracts';
import type { Database } from '@rodnapamet/db';
import {
  differences,
  MOST_WAITING_CORRECTIONS,
  withSources,
  type Member,
  type PlaceChanges,
  type Standing,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { firstOf, mayDecide, mustHavePage, PLACE, placeOf, wrongWith } from './page.ts';

export interface SuggestionTools {
  readonly database: Pick<Database, 'withViewer'>;
  readonly clock: Clock;
}

/** Shows a member what they can correct on a page. */
export const openPage = (
  { member, standing }: { readonly member: Member; readonly standing: Standing | undefined },
  settlement: string,
  { database }: Pick<SuggestionTools, 'database'>,
): Promise<OpenedPlacePage> =>
  database.withViewer(member, async (tx) => {
    const { version, facts, language } = await mustHavePage(tx, settlement);
    const place = await tx.settlement.findUniqueOrThrow({
      where: { id: settlement },
      select: PLACE,
    });
    return {
      place: placeOf(place),
      language: language ?? null,
      version,
      facts: { ...facts, names: [...facts.names] },
      canDecide: mayDecide(standing, settlement),
    };
  });

/**
 * Keeps what a member wants to change on a page until somebody decides. We keep the changes and not the
 * page that they want: then two corrections of different parts of a page do not stand in each other's way.
 */
export const suggestCorrection = (
  member: Member,
  settlement: string,
  { version, facts, source }: CorrectionWish,
  { database, clock }: SuggestionTools,
): Promise<void> =>
  database.withViewer(member, async (tx) => {
    const now = clock.now();
    const page = await mustHavePage(tx, settlement);
    if (page.version !== version) throw new Refusal('conflict');
    const wanted = { ...facts, names: withSources(facts.names, page.facts.names) };
    const changes = differences(page.facts, wanted);
    const wrong = wrongWith(changes, wanted, page, now);
    if (wrong.length > 0) {
      throw new Refusal('bad_request', { fields: wrong.map((part) => `body.facts.${part}`) });
    }
    if (Object.keys(changes).length === 0) {
      throw new Refusal('bad_request', { fields: ['body.facts'] });
    }
    // The database shows a member only their own.
    const waiting = await tx.correction.count({ where: { state: 'waiting' } });
    if (waiting >= MOST_WAITING_CORRECTIONS) throw new Refusal('rate_limited');
    const kept: object = changes;
    await tx.correction.createMany({
      data: {
        ...{ id: randomUUID(), memberId: member.id, settlement },
        ...{ changes: kept, source, sentAt: now },
      },
    });
  });

/** What a member has suggested, the latest first, and what became of it. */
export const listOwnCorrections = (
  member: Member,
  { settlement, after }: CorrectionsWish,
  { database }: Pick<SuggestionTools, 'database'>,
): Promise<OwnCorrections> =>
  database.withViewer(member, async (tx) => {
    const found = await tx.correction.findMany({
      where: settlement === undefined ? {} : { settlement },
      select: {
        ...{ id: true, changes: true, source: true, sentAt: true },
        ...{ state: true, decidedAt: true, reason: true, place: { select: PLACE } },
      },
      orderBy: [{ sentAt: 'desc' }, { id: 'desc' }],
      ...(after !== undefined && { cursor: { id: after }, skip: 1 }),
      take: CORRECTIONS_AT_ONCE + 1,
    });
    const { shown, next } = firstOf(found, CORRECTIONS_AT_ONCE);
    return {
      corrections: shown.map(({ place, changes, sentAt, decidedAt, ...correction }) => ({
        ...correction,
        place: placeOf(place),
        changes: inAnswer(changes),
        sentAt: sentAt.toISOString(),
        decidedAt: decidedAt?.toISOString() ?? null,
      })),
      next,
    };
  });

type ChangesInAnswer = OwnCorrections['corrections'][number]['changes'];

/** Only suggestCorrection writes them, so they are what it has written. */
export const changesOf = (written: unknown) => written as PlaceChanges;
export const inAnswer = (written: unknown) => written as ChangesInAnswer;
