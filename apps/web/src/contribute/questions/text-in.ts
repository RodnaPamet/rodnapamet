/** What somebody has typed, or null if it is nothing. */
export const textIn = (entries: FormData, name: string): string | null =>
  // Only a file is anything else, and there is no field for one here.
  ((entries.get(name) as string | null) ?? '').trim() || null;

/** A year, null for nothing, or undefined for what is no year. */
export function yearIn(entries: FormData, name: string): number | null | undefined {
  const text = textIn(entries, name);
  if (text === null) return null;
  return /^\d{4}$/u.test(text) ? Number(text) : undefined;
}
