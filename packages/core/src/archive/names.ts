import {
  mentionsToJudge,
  speakersToJudge,
  type FoundItem,
  type OfItem,
  type ViewerTransaction,
} from '@rodnapamet/db';
import {
  dayInBulgaria,
  MOST_MENTIONS,
  MOST_SPEAKERS,
  periodOf,
  redactMentions,
  redactSpeakers,
  VISITOR,
} from '@rodnapamet/domain';
import type { Clock } from '../clock.ts';
import { mentionIn } from './content.ts';

/** The names that everybody can read on the pages of some items. It asks for much less than all these pages do. */
export async function namesShown(
  tx: ViewerTransaction,
  items: readonly FoundItem[],
  clock: Clock,
): Promise<ReadonlyMap<string, readonly string[]>> {
  const today = dayInBulgaria(clock.now());
  const sounds = items.filter(({ kind }) => kind === 'audio');
  const mentions = await mentionsToJudge(tx, idsOf(items), MOST_MENTIONS + MOST_SPEAKERS);
  const voices = await speakersToJudge(tx, idsOf(sounds), MOST_SPEAKERS);
  return new Map(
    items.map(({ id, kind, edtf, calendar }) => {
      const about = { contributor: null, when: edtf === null ? {} : periodOf({ edtf, calendar }) };
      const people = of(id, mentions).map(mentionIn);
      const speakers = of(id, voices).flatMap(({ mention, ...speaker }) =>
        people
          .filter((each) => each.id === mention)
          .map((who) => ({ ...who, ...speaker, home: null })),
      );
      const others = people.filter(({ role }) => kind !== 'audio' || role !== 'speaks');
      const shown = [
        ...redactMentions(VISITOR, about, others, today),
        ...redactSpeakers(VISITOR, about, speakers, today),
      ];
      return [id, shown.flatMap(({ name }) => name ?? [])];
    }),
  );
}

const idsOf = (items: readonly FoundItem[]) => items.map(({ id }) => id);

const of = <Row>(id: string, rows: readonly OfItem<Row>[]) =>
  rows.filter(({ item }) => item === id);
