import type { ItemKind } from '@rodnapamet/domain';
import { ask } from '../forms/ask.ts';
import { sendFile, type Course, type Sending, type Sent } from '../uploads/send.ts';

/** What somebody gives. */
export type What = Extract<ItemKind, 'photo' | 'document' | 'book' | 'audio'>;

/**
 * How the chosen files belong together: each by itself, photographs in one album, the two sides of one, the pages of
 * one document or book, or the parts of one recording.
 */
export type Together = 'separate' | 'album' | 'sides' | 'pages' | 'parts';

export interface Paths extends Pick<Sending, 'paths'> {
  readonly begin: string;
  readonly remove: string;
}

/** What has become of one file. */
export type Fate =
  | { readonly now: 'waits' }
  | { readonly now: 'goes'; readonly course: Course }
  | { readonly now: 'is there' }
  | { readonly now: 'failed'; readonly why: Exclude<Sent, { readonly outcome: 'arrived' }> };

/** The files of each item that will be begun. */
export function groupsOf(files: readonly File[], together: Together): readonly (readonly File[])[] {
  return together === 'separate' ? files.map((file) => [file]) : [files];
}

/** Page 2 comes before page 10. */
const BY_NAME = new Intl.Collator(undefined, { numeric: true });

/** Pages and parts go by the names of their files, as a scanner or a telephone has counted them. */
export const inOrder = (files: readonly File[], what: What): readonly File[] =>
  what === 'photo' ? files : files.toSorted((one, other) => BY_NAME.compare(one.name, other.name));

/** After these the storage waits for the rest of a file, so its draft has to stay. */
const WAITING: readonly Sent['outcome'][] = ['stopped', 'unfinished'];

/**
 * Begins the items and sends their files, one after the other. "onFate" hears how each file fares, by its place
 * among all of them. The answer holds the numbers of the items to which something has come. Whoever chooses the same
 * files once more, because the connection broke or they stopped, goes on with the draft of the first time.
 */
export async function bring(
  files: readonly File[],
  { what, together }: { readonly what: What; readonly together: Together },
  {
    paths,
    settlement,
    signal,
    onFate,
    send = sendFile,
  }: {
    readonly paths: Paths;
    /** The place from whose page somebody comes. */
    readonly settlement?: string | undefined;
    readonly signal: AbortSignal;
    readonly onFate: (place: number, fate: Fate) => void;
    readonly send?: typeof sendFile;
  },
): Promise<readonly string[]> {
  const kind: ItemKind = together === 'album' ? 'album' : what;
  const reached = new Set<string>();
  let place = 0;
  for (const group of groupsOf(files, together)) {
    const begun = signal.aborted
      ? { outcome: 'stopped' as const }
      : await begin(paths.begin, { kind, settlement });
    let item = 'id' in begun ? begun.id : undefined;
    let isNeeded = false;
    for (const file of group) {
      const here = place;
      place += 1;
      const to = (id: string) =>
        send(file, {
          ...{ item: id, kind, paths: paths.paths, signal },
          onCourse: (course) => {
            onFate(here, { now: 'goes', course });
          },
        });
      let sent: Sent = 'id' in begun && item !== undefined ? await to(item) : (begun as Sent);
      if (sent.outcome === 'double') {
        // If the other item is a draft of the same member, the file belongs there, and so do those after it.
        const again = await to(sent.item);
        if (again.outcome === 'arrived' || WAITING.includes(again.outcome)) {
          item = sent.item;
          sent = again;
        }
      }
      if (sent.outcome === 'arrived' && item !== undefined) reached.add(item);
      if ('id' in begun && item === begun.id) {
        isNeeded = isNeeded || sent.outcome === 'arrived' || WAITING.includes(sent.outcome);
      }
      onFate(here, sent.outcome === 'arrived' ? { now: 'is there' } : { now: 'failed', why: sent });
    }
    // Nobody shall find an empty draft.
    if ('id' in begun && !isNeeded) await ask('DELETE', paths.remove.replace('{id}', begun.id));
  }
  return [...reached];
}

/** The number of a new draft, or why there is none. */
async function begin(
  path: string,
  start: { readonly kind: ItemKind; readonly settlement: string | undefined },
): Promise<{ readonly id: string } | { readonly outcome: 'notYou' | 'unfinished' }> {
  const answer = await ask('POST', path, start);
  if (answer.outcome === 'done') return answer.body as { readonly id: string };
  return { outcome: answer.outcome === 'notYou' ? 'notYou' : 'unfinished' };
}
