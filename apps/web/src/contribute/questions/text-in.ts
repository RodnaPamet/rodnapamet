/** What somebody has typed, or null if it is nothing. */
export const textIn = (entries: FormData, name: string): string | null =>
  // Only a file is anything else, and there is no field for one here.
  ((entries.get(name) as string | null) ?? '').trim() || null;
