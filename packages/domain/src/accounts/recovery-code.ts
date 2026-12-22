/** How many somebody gets at once. Each works once. */
export const RECOVERY_CODES = 10;

/** They look the same on a Bulgarian and on an English keyboard, and none looks like another. */
const SIGNS = 'ABCEHKMPTXY2345679';
const BULGARIAN = 'АВСЕНКМРТХУ';
const GROUPS = 4;
const GROUP_LENGTH = 4;

/**
 * A code that people keep on paper and use when their telephone is gone. Nobody can guess it: there are
 * more than a million million million. The caller brings the chance: a number from 0 to below the limit.
 */
export function newRecoveryCode(chance: (limit: number) => number): string {
  const signs = Array.from({ length: GROUPS * GROUP_LENGTH }, () => SIGNS[chance(SIGNS.length)]);
  return inGroups(signs.join(''));
}

/** What somebody has typed, in the way we write it, or nothing if we never write such a code. */
export function recoveryCodeIn(typed: string): string | undefined {
  const signs = Array.from(typed.toUpperCase().replaceAll(/[\s\p{Pd}]/gu, ''), (sign) => {
    const place = BULGARIAN.indexOf(sign);
    return SIGNS[place === -1 ? SIGNS.indexOf(sign) : place];
  });
  const isWhole = signs.length === GROUPS * GROUP_LENGTH && !signs.includes(undefined);
  return isWhole ? inGroups(signs.join('')) : undefined;
}

const inGroups = (signs: string) =>
  Array.from({ length: GROUPS }, (_, group) =>
    signs.slice(group * GROUP_LENGTH, (group + 1) * GROUP_LENGTH),
  ).join('-');
