import { faultsOf, type Catalogue, type Settlement } from '@rodnapamet/domain';
import { contains, toMetres } from './borders.ts';
import type { Official, Registered } from './official.ts';
import { CORRECTIONS, FORMER, SLUGS, type Former } from './ours.ts';

/** What we add to the official files. Tests bring their own. */
export interface Ours {
  readonly slugs: Readonly<Record<string, string>>;
  readonly corrections: typeof CORRECTIONS;
  readonly former: readonly Former[];
}

const OURS: Ours = { slugs: SLUGS, corrections: CORRECTIONS, former: FORMER };

/**
 * Makes the catalogue from the official files. A settlement keeps the id that it has in the
 * catalogue of before, and a new one gets the next number, so that an id never changes its meaning.
 * Whatever does not fit together is refused.
 */
export function makeCatalogue(
  official: Official,
  before: Catalogue | undefined,
  ours: Ours = OURS,
): Catalogue {
  const known = before?.settlements ?? [];
  const ids = new Map(
    known.flatMap(({ ekatte, id }) => (ekatte === undefined ? [] : [[ekatte, id]])),
  );
  let last = Math.max(0, ...known.map(({ id }) => id));
  const idOf = (ekatte: string) => {
    const id = ids.get(ekatte) ?? (last += 1);
    ids.set(ekatte, id);
    return id;
  };

  const settlements: Settlement[] = [
    ...official.settlements.map((settlement) => ({
      id: idOf(settlement.ekatte),
      ...settlement,
      ...ours.corrections[settlement.ekatte],
      status: 'existing' as const,
    })),
    ...ours.former.map(({ mergedInto, ...settlement }) => ({
      id: idOf(settlement.ekatte),
      ...settlement,
      ...(mergedInto === undefined ? {} : { mergedInto: ids.get(mergedInto) ?? 0 }),
    })),
    ...known.filter(({ ekatte }) => ekatte === undefined),
  ].sort((one, other) => one.id - other.id);

  const catalogue: Catalogue = {
    validOn: official.validOn,
    regions: official.regions.map((region) => ({ ...region, slug: slugOf(region, ours) })),
    municipalities: official.municipalities.map(({ code, name, nameLatin }) => ({
      code,
      name,
      nameLatin,
    })),
    settlements,
  };
  const present = new Set(settlements.map(({ id }) => id));
  const faults = [
    ...faultsOf(catalogue),
    ...differencesFromRegister(official),
    ...outsideTheirMunicipality(official),
    ...known
      .filter(({ id }) => !present.has(id))
      .map(
        ({ ekatte, name }) =>
          `${String(ekatte)} ${name} left the register. Say what became of it in ours.ts.`,
      ),
  ];
  if (faults.length > 0) throw new Error(['The files do not fit together:', ...faults].join('\n'));
  return catalogue;
}

function slugOf({ code, nameLatin }: { code: string; nameLatin: string }, { slugs }: Ours): string {
  return slugs[code] ?? nameLatin.toLowerCase().replaceAll(' ', '-');
}

/** The map files and the register come from one office, but not from one day. */
function differencesFromRegister({ regions, municipalities, settlements, register }: Official) {
  const line = ({ ekatte, name, kind, municipality }: Registered) =>
    // "Бов (Гара Бов)" is only "Бов" in the register, where another Бов is beside it.
    `${ekatte} ${name.replace(/ \(.+\)$/u, '')}, ${kind} in ${municipality}`;
  return [
    ...onlyInOne('region', regions.map(codeOf), register.regions),
    ...onlyInOne('municipality', municipalities.map(codeOf), register.municipalities),
    ...onlyInOne('settlement', settlements.map(line), register.settlements.map(line)),
  ];
}

const codeOf = ({ code }: { code: string }) => code;

function onlyInOne(what: string, map: readonly string[], register: readonly string[]): string[] {
  const inMap = new Set(map);
  const inRegister = new Set(register);
  return [
    ...map
      .filter((one) => !inRegister.has(one))
      .map((one) => `Only the map has the ${what} ${one}.`),
    ...register
      .filter((one) => !inMap.has(one))
      .map((one) => `Only the register has the ${what} ${one}.`),
  ];
}

function outsideTheirMunicipality({ municipalities, settlements }: Official): string[] {
  const borders = new Map(municipalities.map(({ code, borders: rings }) => [code, rings]));
  return settlements
    .filter((place) => !contains(borders.get(place.municipality) ?? [], toMetres(place)))
    .map(({ ekatte, name, municipality }) => `${ekatte} ${name} lies outside ${municipality}.`);
}
