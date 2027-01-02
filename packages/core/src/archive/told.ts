import type { PlaceOfPage } from '@rodnapamet/contracts';
import type { ViewerTransaction } from '@rodnapamet/db';
import {
  dayInBulgaria,
  FILES_OF,
  redactMentions,
  type Member,
  type ShownMention,
} from '@rodnapamet/domain';
import { PLACE, placeOf } from '../corrections/page.ts';
import { consentsTo, type PictureConsent } from './agreed.ts';
import type { ItemContent } from './content.ts';
import { asTold, interviewOf, type OwnInterview } from './interview.ts';
import type { ItemTables } from './move.ts';
import { ownFilesOf, type OwnFile } from './own-files.ts';

/** All that has been told of an item. Only its contributor reads it, and whoever reviews it. */
export interface ToldItem extends Omit<ItemContent, 'mentions' | 'when'> {
  /** Whoever speaks in a recording is in the interview. */
  readonly mentions: readonly ShownMention[];
  /** The settlements of the facts, with what people call them. */
  readonly places: readonly PlaceOfPage[];
  readonly files: readonly OwnFile[];
  /** Who has agreed to be seen, if it is a photograph. */
  readonly consents: readonly PictureConsent[];
  /** Nothing if it is not a recording. */
  readonly interview: ToldInterview | null;
}

export interface ToldInterview extends OwnInterview {
  /** The settlements that the speakers are from, with what people call them. */
  readonly homes: readonly PlaceOfPage[];
}

/** Whose item it is, and who reviews it at this moment. */
export interface ItemOf {
  readonly id: string;
  readonly contributor: string | null;
  readonly reviewer?: string;
}

type Tables = ItemTables & Pick<ViewerTransaction, 'consent' | 'settlement' | 'speaker'>;

export async function toldOf(
  tx: Tables,
  viewer: Member,
  { id, ...people }: ItemOf,
  { when, mentions, ...content }: ItemContent,
  now: Date,
): Promise<ToldItem> {
  const { kind, settlements } = content.facts;
  const item = { ...people, when };
  const interview = await interviewOf(tx, id);
  const homes = interview?.speakers.flatMap(({ home }) => home?.settlement ?? []) ?? [];
  return {
    ...content,
    places: await placesOf(tx, settlements),
    files: await ownFilesOf(tx, id, FILES_OF[kind].most),
    consents: await consentsTo(tx, id),
    mentions: redactMentions(
      viewer,
      item,
      mentions.filter(({ role }) => !(interview && role === 'speaks')),
      dayInBulgaria(now),
    ),
    interview: interview && {
      ...asTold(viewer, item, interview, now),
      homes: await placesOf(tx, homes),
    },
  };
}

/** What people call these settlements. */
export async function placesOf(
  tx: Pick<Tables, 'settlement'>,
  ids: readonly string[],
): Promise<PlaceOfPage[]> {
  const where = { id: { in: [...ids] } };
  return (await tx.settlement.findMany({ where, select: PLACE, take: ids.length })).map(placeOf);
}
