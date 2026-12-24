import type { Settlement } from '@rodnapamet/domain';

/**
 * What the official files do not say, or say wrongly. Every line here has its reason beside it.
 */

/** Two regions share one name, so their addresses cannot come from it. */
export const SLUGS: Readonly<Record<string, string>> = {
  SOF: 'sofia',
  SFO: 'sofia-oblast',
};

/** By EKATTE: what replaces a value of the file. */
export const CORRECTIONS: Readonly<
  Record<string, Partial<Pick<Settlement, 'name' | 'nameLatin'>>>
> = {
  // The last letter is a Cyrillic one in the file, so nobody would find the name.
  '47319': { nameLatin: 'Markovo' },
};

/** A settlement that the register no longer has. Its page and its archive stay. */
export type Former = Omit<Settlement, 'id' | 'ekatte' | 'mergedInto'> & {
  readonly ekatte: string;
  /** The EKATTE of the settlement to which it belongs now. */
  readonly mergedInto?: string;
};

export const FORMER: readonly Former[] = [
  // Decision 432 of the Council of Ministers of 5 July 2022 joined it to Pomorie. The place is
  // where the national register of geographical names of the cadastre agency has it.
  {
    ekatte: '35691',
    name: 'Каменар',
    nameLatin: 'Kamenar',
    kind: 'village',
    municipality: 'BGS17',
    latitude: 42.62634,
    longitude: 27.57386,
    status: 'merged',
    mergedInto: '57491',
  },
];
