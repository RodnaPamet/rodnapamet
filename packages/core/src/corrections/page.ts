import { Refusal, type PlaceOfPage } from '@rodnapamet/contracts';
import {
  pageOf,
  type PageOfSettlement,
  type SystemTransaction,
  type ViewerTransaction,
} from '@rodnapamet/db';
import {
  dayInBulgaria,
  wrongParts,
  type PlaceFacts,
  type SettlementKind,
  type Standing,
  may,
} from '@rodnapamet/domain';

/** Whether somebody may decide what stands on the page of this settlement. */
export const mayDecide = (who: Standing | undefined, settlement: string) =>
  may(who, 'decide_correction', settlement);

/** A settlement that is a part of another one today has no page either. */
export async function mustHavePage(
  tx: ViewerTransaction | SystemTransaction,
  settlement: string,
): Promise<PageOfSettlement> {
  const page = await pageOf(tx, settlement);
  if (page === undefined) throw new Refusal('not_found');
  return page;
}

/** What a change makes wrong. What was so before it is not the fault of whoever suggests it. */
export function wrongWith(
  changes: object,
  wanted: PlaceFacts,
  page: PageOfSettlement,
  now: Date,
): (keyof PlaceFacts)[] {
  const year = Number(dayInBulgaria(now).slice(0, 4));
  return wrongParts(wanted, page, year).filter((part) => part in changes);
}

/** What has to be read of a settlement to say which one it is. */
export const PLACE = {
  ...{ id: true, name: true, kind: true },
  area: { select: { name: true } },
} as const;

export const placeOf = ({
  area,
  ...place
}: {
  readonly id: string;
  readonly name: string;
  readonly kind: SettlementKind;
  readonly area: { readonly name: string } | null;
}): PlaceOfPage => ({ ...place, municipality: area?.name ?? null });

/** One more than is shown was read, to know whether there is more. */
export function firstOf<Item extends { readonly id: string }>(
  found: readonly Item[],
  most: number,
): { readonly shown: readonly Item[]; readonly next: string | null } {
  const shown = found.slice(0, most);
  return { shown, next: found.length > most ? (shown.at(-1)?.id ?? null) : null };
}
