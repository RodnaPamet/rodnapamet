/**
 * ЕГН, the Bulgarian personal number. We never store or show one (rule G10; ЗЗЛД, чл. 25ж), so
 * text fields refuse input that contains a valid one.
 *
 * Ten digits: YYMMDD, three serial digits, one check digit. The century is folded into the month:
 * +20 for births in 1800-1899 and +40 for births from 2000.
 */
const WEIGHTS = [2, 4, 8, 5, 10, 9, 7, 3, 6] as const;

/** Of births whose month is written as 1 to 12, 21 to 32 and 41 to 52. */
const CENTURIES = [1900, 1800, 2000];

/** Stands where a ЕГН was. */
export const HIDDEN_EGN = '[ЕГН]';

/** Ten digits standing alone, also when written in groups such as "750102 0018". */
const CANDIDATE = /(?<!\d)\d(?:[ \u00a0.-]?\d){9}(?!\d)/gu;

export function isValidEgn(value: string): boolean {
  if (!/^\d{10}$/u.test(value)) return false;
  return hasRealBirthDate(value) && checkDigit(value) === Number(value.charAt(9));
}

/** True when free text contains a valid ЕГН. Catches digits; handwriting in scans needs a person. */
export function containsEgn(text: string): boolean {
  return [...text.matchAll(CANDIDATE)].some(([match]) => isValidEgn(match.replace(/\D/gu, '')));
}

/** Free text with a mark in place of every valid ЕГН, for text that nobody types and that we cannot refuse. */
export function withoutEgn(text: string): string {
  return text.replace(CANDIDATE, (match) =>
    isValidEgn(match.replace(/\D/gu, '')) ? HIDDEN_EGN : match,
  );
}

function checkDigit(egn: string): number {
  const sum = WEIGHTS.reduce(
    (total, weight, index) => total + weight * Number(egn.charAt(index)),
    0,
  );
  return (sum % 11) % 10;
}

function hasRealBirthDate(egn: string): boolean {
  const yearInCentury = Number(egn.slice(0, 2));
  const codedMonth = Number(egn.slice(2, 4));
  const day = Number(egn.slice(4, 6));

  const century = CENTURIES[Math.floor(codedMonth / 20)] ?? Number.NaN;
  const month = (codedMonth % 20) - 1;
  // A day or month that does not exist runs over into another month.
  return new Date(Date.UTC(century + yearInCentury, month, day)).getUTCMonth() === month;
}
