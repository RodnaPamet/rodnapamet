import type { Texts } from '../places/names.ts';

interface Known {
  readonly name: string;
  readonly bornIn?: number;
  readonly diedIn?: number;
}

/** "баба Донка (1891–1974)", as far as the years are known. */
export function sayYears({ name, bornIn, diedIn }: Known, t: Texts): string {
  const born = bornIn === undefined ? undefined : String(bornIn);
  const died = diedIn === undefined ? undefined : String(diedIn);
  if (born !== undefined && died !== undefined) return t('item.years.both', { name, born, died });
  if (born !== undefined) return t('item.years.born', { name, born });
  return died === undefined ? name : t('item.years.died', { name, died });
}
