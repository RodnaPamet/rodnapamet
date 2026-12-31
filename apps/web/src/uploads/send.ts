import type { FileOnItsWay, PartAddresses } from '@rodnapamet/contracts';
import {
  fileTypeOf,
  MOST_PARTS_AT_ONCE,
  partsOf,
  wrongOfFile,
  type FileFault,
  type FileType,
  type ItemKind,
} from '@rodnapamet/domain';
import { ask } from '../forms/ask.ts';
import { fingerprintOf, partOf } from './fingerprint.ts';
import { put, type Put } from './put.ts';
import { rest, type Rest } from './rest.ts';

/** "allowance": the member has no more room. "files": the item has as many as it can have. */
export type WrongFile = 'film' | 'type' | 'size' | 'files' | 'allowance';

export type Sent =
  | { readonly outcome: 'arrived'; readonly id: string }
  /** The server has looked at it and does not take it. Most of the time it says so only later. */
  | { readonly outcome: 'refused'; readonly id: string; readonly fault: FileFault }
  /** The same file is in this item already: another one of the member, or one that everybody can see. */
  | { readonly outcome: 'double'; readonly item: string }
  | { readonly outcome: 'wrong'; readonly wrong: WrongFile }
  /**
   * "unreadable": the browser can not read the file, for example because it was moved. "unfinished": the
   * connection was gone for too long. "stopped": somebody stopped it. After the last two, sending the same
   * file again goes on where it ended, also days later and in another browser.
   */
  | { readonly outcome: 'unreadable' | 'unfinished' | 'stopped' | 'notYou' | 'gone' | 'taken' };

export interface Course {
  /** "reading": nothing is sent yet. "waiting": the connection broke and we try again soon. */
  readonly now: 'reading' | 'sending' | 'waiting';
  /** So many of its bytes have arrived. */
  readonly sent: number;
}

export interface Sending {
  /** The item that it belongs to, and what this one is. */
  readonly item: string;
  readonly kind: ItemKind;
  /** From the contracts, with "{id}" in them. */
  readonly paths: {
    readonly announce: string;
    readonly addresses: string;
    readonly arrival: string;
  };
  readonly signal: AbortSignal;
  readonly onCourse: (course: Course) => void;
}

/** So many parts go at the same time while the connection holds. After it broke once, one after another. */
const LANES = 3;

/** Seconds before each further try, as long as no part arrives in between. Then we give up. */
const RESTS = [1, 2, 4, 8, 15, 30, 30, 30, 30, 30, 30];

/** Sends a file in parts, straight to the storage. Whatever breaks on the way, it goes on from there. */
export async function sendFile(
  file: File,
  { item, kind, paths, signal, onCourse }: Sending,
  tools: { readonly put: Put; readonly rest: Rest } = { put, rest },
): Promise<Sent> {
  const type = fileTypeOf(file);
  if (!type || type === 'film') return { outcome: 'wrong', wrong: type ?? 'type' };
  const wrong = wrongOfFile(kind, { type, size: file.size });
  if (wrong) return { outcome: 'wrong', wrong };

  onCourse({ now: 'reading', sent: 0 });
  const fingerprint = await fingerprintOf(file).catch(() => undefined);
  if (!fingerprint) return { outcome: 'unreadable' };

  const sender = senderOf(file, { signal, onCourse, put: tools.put, path: paths.addresses });
  let tries = 0;
  while (!signal.aborted) {
    const told = await tell(paths, item, { type, size: file.size, fingerprint }, sender);
    if (told !== 'broken') return told;
    if (sender.hasMoved()) tries = 0;
    const seconds = RESTS[tries];
    if (seconds === undefined) return { outcome: 'unfinished' };
    sender.say('waiting');
    // Without any connection it is no use to count: a train may stand in a tunnel for an hour.
    if (!(await tools.rest(seconds * 1000, signal))) tries += 1;
  }
  return { outcome: 'stopped' };
}

interface Announcement {
  readonly type: FileType;
  readonly size: number;
  readonly fingerprint: string;
}

/**
 * One try from the beginning. The server knows best which parts are there, so every try starts with asking it:
 * telling of the same file again changes nothing.
 */
async function tell(
  paths: Sending['paths'],
  item: string,
  announcement: Announcement,
  sender: Sender,
): Promise<Sent | 'broken'> {
  const told = await ask('POST', paths.announce.replace('{id}', item), announcement);
  if (told.outcome === 'failed' || told.outcome === 'tooMany') return 'broken';
  if (told.outcome === 'wrong') {
    // The contract has no other fields that a file from here can get wrong.
    return { outcome: 'wrong', wrong: told.fields[0] as WrongFile };
  }
  if (told.outcome !== 'done') {
    const { outcome, duplicateOf } = told;
    return duplicateOf ? { outcome: 'double', item: duplicateOf } : { outcome };
  }
  const file = told.body as FileOnItsWay;
  if (file.state !== 'awaited') return endOf(file);
  const { id, missing } = file;
  if (!(await sender.send(id, missing))) return 'broken';
  const end = await ask('POST', paths.arrival.replace('{id}', id));
  return end.outcome === 'done' ? endOf(end.body as FileOnItsWay) : 'broken';
}

function endOf({ id, state, fault }: FileOnItsWay): Sent | 'broken' {
  if (fault) return { outcome: 'refused', id, fault };
  return state === 'awaited' ? 'broken' : { outcome: 'arrived', id };
}

interface Sender {
  /** Sends these parts, and answers whether all of them arrived. */
  readonly send: (id: string, missing: readonly number[]) => Promise<boolean>;
  /** Whether a part arrived since somebody asked the last time. */
  readonly hasMoved: () => boolean;
  readonly say: (now: Course['now']) => void;
}

function senderOf(
  file: File,
  {
    signal,
    onCourse,
    put,
    path,
  }: Pick<Sending, 'signal' | 'onCourse'> & { put: Put; path: string },
): Sender {
  /** How many bytes of each part have left. */
  const sent = new Map<number, number>();
  let hasMoved = false;
  let lanes = LANES;

  const say = (now: Course['now']) => {
    onCourse({ now, sent: [...sent.values()].reduce((sum, bytes) => sum + bytes, 0) });
  };

  async function sendSome(id: string, parts: readonly number[]): Promise<boolean> {
    const given = await ask('POST', path.replace('{id}', id), { parts });
    if (given.outcome !== 'done') return false;
    const left = [...(given.body as PartAddresses).addresses];
    const lost: number[] = [];
    const lane = async () => {
      for (let next = left.shift(); next && lost.length === 0; next = left.shift()) {
        const { number, address } = next;
        const bytes = partOf(file, number);
        const count = (bytesSent: number) => {
          sent.set(number, bytesSent);
          say('sending');
        };
        const isThere = await put(address, bytes, { signal, onSent: count });
        count(isThere ? bytes.size : 0);
        if (isThere) hasMoved = true;
        else lost.push(number);
      }
    };
    await Promise.all(Array.from({ length: lanes }, lane));
    // A line that breaks often loses the beginning of every part that is on its way.
    if (lost.length > 0) lanes = 1;
    return lost.length === 0;
  }

  return {
    say,
    hasMoved: () => {
      const answer = hasMoved;
      hasMoved = false;
      return answer;
    },
    send: async (id, missing) => {
      for (const { number, size } of partsOf(file.size)) {
        sent.set(number, missing.includes(number) ? 0 : size);
      }
      say('sending');
      for (let from = 0; from < missing.length; from += MOST_PARTS_AT_ONCE) {
        if (!(await sendSome(id, missing.slice(from, from + MOST_PARTS_AT_ONCE)))) return false;
      }
      return true;
    },
  };
}
