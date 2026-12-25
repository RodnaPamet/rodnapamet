import type { SettlementAbroad } from '@rodnapamet/domain';

/** Kinds of things in Wikidata, by what they mean for us. The names beside them are Wikidata's. */
const TOWNS = [
  'Q3957', // town
  'Q515', // city
  'Q1549591', // big city
  'Q16858213', // town in Romania
  'Q640364', // municipality of Romania
  'Q34843301', // county seat in Romania
  'Q12131624', // city of Ukraine
  'Q815324', // town municipality of Turkey
  'Q37800986', // Serbian city
];

const VILLAGES = [
  'Q532', // village
  'Q1529096', // village of Turkey
  'Q17051044', // mahalle: since 2012 every village in the big provinces of Turkey
  'Q21672098', // village of Ukraine
  'Q121366249', // rural settlement in Ukraine
  'Q659103', // commune of Romania, called after its main village
  'Q19884342', // village of North Macedonia
];

/** Nobody has said more exactly what it is. */
const SETTLEMENT = 'Q486972';

/** "Village" often stands beside them, because it was one. */
const GONE = [
  'Q22674925', // former settlement
  'Q350895', // abandoned village
  'Q21507948', // former village
  'Q74047', // ghost town
];

/** A village that a town has grown around. */
const QUARTERS = [
  'Q123705', // neighborhood
  'Q188509', // suburb
];

/** Things that somebody has also called a settlement, though no family comes from there. */
const SOMETHING_ELSE = [
  'Q44613', // monastery
  'Q23442', // island
  'Q207524', // islet
  'Q57831', // fortress
  'Q57821', // fortification
  'Q839954', // archaeological site
  'Q148837', // polis
  'Q15661340', // ancient city
  'Q40357', // prison
];

/** What Wikidata means with these kinds, or nothing if it is no settlement. */
export function kindOf(
  kinds: readonly string[],
): Pick<SettlementAbroad, 'kind' | 'status'> | undefined {
  const isOneOf = (known: readonly string[]) => kinds.some((kind) => known.includes(kind));
  const isSettlement = kinds.includes(SETTLEMENT) && !isOneOf(SOMETHING_ELSE);
  if (isOneOf(TOWNS)) return { kind: 'town', status: 'existing' };
  if (!isOneOf(VILLAGES) && !isOneOf(GONE) && !isSettlement) return undefined;
  if (isOneOf(QUARTERS)) return { kind: 'quarter', status: 'existing' };
  return { kind: 'village', status: isOneOf(GONE) ? 'abandoned' : 'existing' };
}
