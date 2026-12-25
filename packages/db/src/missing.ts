import {
  FIRST_OF_MEMBERS,
  obscurityOf,
  toLatin,
  type MissingPlace,
  type PlaceFacts,
} from '@rodnapamet/domain';
import { PAGES, writeNames, type RawSql } from './corrections.ts';
import type { SystemTransaction } from './database.ts';

/**
 * Gives a place that a member told us of a number and a page. It belongs to the municipality of the
 * place `near` it, and its first version says from where it is known.
 */
export async function addPlace(
  tx: SystemTransaction,
  { name, kind, status, point, history, source }: MissingPlace,
  { near, now }: { readonly near: string; readonly now: Date },
): Promise<string> {
  const raw = tx as unknown as RawSql;
  // One place at a time gets the next number, and never while the import writes the names of all others.
  await raw.$executeRaw`SELECT pg_advisory_xact_lock(${PAGES})`;
  const [next] = await raw.$queryRaw<{ id: string }[]>`
    SELECT (greatest(max(id::integer) + 1, ${FIRST_OF_MEMBERS}))::text AS id FROM settlement`;
  const id = next?.id ?? String(FIRST_OF_MEMBERS);
  const area = await tx.area.findFirst({
    where: { settlements: { some: { id: near } } },
    select: { id: true, name: true, country: true, whole: { select: { name: true } } },
  });

  await tx.settlement.createMany({
    data: {
      ...{ id, name, nameLatin: toLatin(name), kind, status, municipality: area?.id ?? null },
      ...{ latitude: point?.latitude ?? null, longitude: point?.longitude ?? null },
      ...{ history, historySource: history === null ? null : source },
    },
  });
  const told: PlaceFacts = {
    ours: name,
    point,
    names: [],
    history: history === null ? null : { text: history, source },
  };
  const content = { ...told } as object;
  await tx.settlementVersion.createMany({
    data: { settlement: id, number: 1, content, source, madeAt: now },
  });

  const isAbroad = area !== null && area.country !== 'BG';
  const [municipality, region] = [area?.name, isAbroad ? undefined : area?.whole?.name];
  const obscurity = obscurityOf({ name, kind, status, municipality, region, isAbroad });
  await writeNames(
    raw,
    [{ settlement: Number(id), language: 'bg', name, kind: 'present', source: 'members' }],
    new Map([[Number(id), obscurity]]),
    id,
  );
  return id;
}
