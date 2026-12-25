/**
 * The name of a place in the address of its page: "Veliko Tarnovo" becomes "veliko-tarnovo". Within one
 * region or land each municipality has its own, which the checks of the lists make sure of.
 */
export const inAddress = (nameLatin: string): string =>
  (nameLatin.toLowerCase().match(/[a-z]+/gu) ?? []).join('-');
