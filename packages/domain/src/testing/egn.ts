/** Builds a synthetic number with a correct check digit. No real person's number appears here. */
export function makeEgn(year: number, month: number, day: number, serial: number): string {
  const offset = year >= 2000 ? 40 : year < 1900 ? 20 : 0;
  const pad = (n: number, width: number) => String(n).padStart(width, '0');
  const nine = pad(year % 100, 2) + pad(month + offset, 2) + pad(day, 2) + pad(serial, 3);
  const weights = [2, 4, 8, 5, 10, 9, 7, 3, 6];
  const sum = [...nine].reduce((total, digit, i) => total + Number(digit) * (weights[i] ?? 0), 0);
  return nine + String((sum % 11) % 10);
}
