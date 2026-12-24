/** Long enough that nobody finds the slip of somebody else by trying. */
export const SLIP_DIGITS = 12;

/** As it stands on the slip: in three groups, which are easier to read out and to type. */
export const writeSlipCode = (digits: string): string =>
  digits.replaceAll(/(?<=^(?:\d{4})+)(?=\d)/gu, ' ');

/** The digits of what somebody has typed, however they divide them. Nothing if it is no such code. */
export function readSlipCode(typed: string): string | undefined {
  const digits = typed.replaceAll(/[\s\p{Pd}.]/gu, '');
  return digits.length === SLIP_DIGITS && /^\d+$/u.test(digits) ? digits : undefined;
}
