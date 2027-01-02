import { NotTheExport } from '@rodnapamet/core/old-accounts';

/** What a report says about each outcome, and whether somebody may want to look at what it is about. */
export type Said<Outcome extends string> = Readonly<
  Record<Outcome, readonly [text: string, isToList: boolean]>
>;

export type Print = (line: string) => void;

/** Brings something over from the old site, or only says what would happen. */
export async function tellWhatComes<Outcome extends string, Id>(
  bring: () => Promise<Readonly<Record<Outcome, readonly Id[]>>>,
  said: Said<Outcome>,
  { isToWrite, perLine, print }: { isToWrite: boolean; perLine: number; print: Print },
): Promise<number> {
  try {
    const report = await bring();
    for (const [outcome, [text, isToList]] of Object.entries(said) as [
      Outcome,
      Said<Outcome>[Outcome],
    ][]) {
      const ids = report[outcome];
      print(`${String(ids.length).padStart(6)} ${text}`);
      if (isToList)
        for (let at = 0; at < ids.length; at += perLine)
          print(`       ${ids.slice(at, at + perLine).join(' ')}`);
    }
    print(isToWrite ? 'Done.' : 'Nothing was written. Add --write to do it.');
    return 0;
  } catch (error) {
    if (!(error instanceof NotTheExport)) throw error;
    print(error.message);
    return 1;
  }
}
