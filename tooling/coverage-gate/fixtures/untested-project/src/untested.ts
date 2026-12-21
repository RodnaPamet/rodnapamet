export function describeAge(age: number | undefined, living: boolean): string {
  if (age === undefined) return living ? 'жив' : 'неизвестно';
  if (age > 100 && living) return 'столетник';
  return age < 1 || !living ? 'друго' : String(age);
}
