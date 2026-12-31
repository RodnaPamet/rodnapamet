import type { ViewerTransaction } from '@rodnapamet/db';
import { MOST_CONSENTS, worthOf, type ConsentGiven, type Worth } from '@rodnapamet/domain';

/** Somebody has agreed that a photograph is shown on which they can be recognised. */
export interface PictureConsent {
  readonly id: string;
  readonly way: ConsentGiven;
  readonly givenAt: Date;
  readonly worth: Worth;
}

/** All consents to an item, the oldest first. Of whom they are is known only to whoever has asked these people. */
export async function consentsTo(
  tx: Pick<ViewerTransaction, 'archiveFile' | 'consent'>,
  itemId: string,
): Promise<readonly PictureConsent[]> {
  const rows = await tx.consent.findMany({
    where: { thingId: itemId, purpose: 'photo' },
    select: { id: true, way: true, givenAt: true, withdrawal: { select: { withdrawnAt: true } } },
    orderBy: [{ givenAt: 'asc' }, { id: 'asc' }],
    take: MOST_CONSENTS,
  });
  const files = await tx.archiveFile.aggregate({ where: { itemId }, _max: { begunAt: true } });
  const [others, lastPicture] = [rows.map(given), files._max.begunAt];
  return rows.map(({ id, way, givenAt, withdrawal }) => ({
    ...{ id, way, givenAt },
    worth: worthOf(given({ givenAt, withdrawal }), { others, lastPicture }),
  }));
}

const given = ({
  givenAt,
  withdrawal,
}: {
  readonly givenAt: Date;
  readonly withdrawal: { readonly withdrawnAt: Date } | null;
}) => ({ givenAt, endedAt: withdrawal?.withdrawnAt ?? null });
