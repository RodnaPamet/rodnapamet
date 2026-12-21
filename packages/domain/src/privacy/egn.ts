/**
 * ЕГН, the Bulgarian personal number. We never store or show one (rule G10; ЗЗЛД, чл. 25ж), so
 * text fields refuse input that contains a valid one.
 *
 * Ten digits: YYMMDD, three serial digits, one check digit. The century is folded into the month:
 * +20 for births in 1800-1899 and +40 for births from 2000.
 */
const WEIGHTS = [2, 4, 8, 5, 10, 9, 7, 3, 6] as const;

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

  const [century, month] =
    codedMonth > 40
      ? [2000, codedMonth - 40]
      : codedMonth > 20
        ? [1800, codedMonth - 20]
        : [1900, codedMonth];

  const date = new Date(Date.UTC(century + yearInCentury, month - 1, day));
  return month >= 1 && month <= 12 && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}
