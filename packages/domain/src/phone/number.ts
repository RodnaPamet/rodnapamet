/** What people put between the digits, and what telephones add unseen when a number is copied. */
const BETWEEN = /[\s()./\p{Pd}\p{Cf}]/gu;

/**
 * The beginnings that the national numbering plan gives to mobile networks. All of these numbers have
 * nine digits after the zero.
 */
const MOBILE = /^(?:(?:\+|00)?3590?|0)?(?<rest>(?:8[789]|9[89])\d{7})$/u;

/**
 * A Bulgarian mobile number in the one way that works from everywhere, such as +359881234567, or
 * nothing if it is not one. So it does not matter how somebody writes it, and each telephone has one
 * account.
 */
export function bulgarianMobile(text: string): string | undefined {
  const rest = MOBILE.exec(text.replaceAll(BETWEEN, ''))?.groups?.['rest'];
  return rest && `+359${rest}`;
}
