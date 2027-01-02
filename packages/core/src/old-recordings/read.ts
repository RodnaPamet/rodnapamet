import { line, lines } from '@rodnapamet/contracts';
import {
  fileKindOf,
  formOfOldApp,
  initialsOf,
  keptTypeOf,
  LONGEST_DESCRIPTION,
  MENTIONED_NAME,
  placeOfOldApp,
  saysNothing,
  type FormOfOldApp,
  type KeptType,
  type PlaceOfOldApp,
} from '@rodnapamet/domain';
import { z } from 'zod';
import { oldAccountId } from '../old-accounts/read.ts';
import { column, momentOf, NotTheExport, oldId, readTable } from '../old-site/export.ts';

/** A recording of the old site, as its app wrote it down in 2021. */
export interface OldRecording {
  /** What it is called there. Only our own team can look up what that is. */
  readonly guid: string;
  /** What everything about it becomes here. */
  readonly ids: Readonly<Record<'file' | 'item' | 'maker' | 'speaker', string>>;
  /** What the account becomes here that it was sent from. */
  readonly accountId: string | null;
  /** Nothing if it is a kind of recording that we do not know. */
  readonly form: FormOfOldApp | null;
  /** Nothing if it names no file, or one that is neither a sound nor a film that we can play. */
  readonly file: { readonly name: string; readonly type: KeptType } | null;
  /** Nothing if it was never told, or is no age. */
  readonly age: number | null;
  /** Who speaks, and who held the telephone. Nothing if we could not show the name here. */
  readonly speaker: string | null;
  readonly maker: string | null;
  readonly description: string | null;
  /** Whether something stood there that we cannot take. */
  readonly isTextLeftOut: boolean;
  readonly place: PlaceOfOldApp | null;
  /** When it was sent, which is the day of the recording or soon after: "2021-05-04". */
  readonly day: string | null;
}

/** Numbers are numbers or text, and nothing may be missing without somebody hearing of it. */
const counted = column.transform((written) => (written?.trim() ? Number(written) : Number.NaN));

const VIDEO = z.object({
  // It stands in the report, so nothing else may stand in it.
  Guid: z.string().regex(/^[0-9a-f-]{8,36}$/iu),
  UserId: counted,
  VideoType: counted,
  Subject: column,
  Age: counted,
  Description: column,
  Village: column,
  Operator: column,
  SubType: column,
  FileName: column,
  AddedDate: column,
});
type Video = z.output<typeof VIDEO>;

const OLDEST = 130;

/** Reads the recordings of the old site from what phpMyAdmin exports as JSON. The oldest comes first. */
export const readOldRecordings = (text: string): readonly OldRecording[] =>
  readTable(text, { table: 'videos', row: VIDEO, keyOf: ({ Guid }) => Guid.toLowerCase() })
    .toSorted((one, other) => (one.AddedDate ?? '').localeCompare(other.AddedDate ?? ''))
    .map(recordingOf);

function recordingOf(video: Video): OldRecording {
  const { Guid: guid, UserId, VideoType, Age, FileName, AddedDate } = video;
  const what = `videos/${guid.toLowerCase()}`;
  const type = FileName === null ? undefined : keptTypeOf(FileName);
  const told = [video.Description, video.SubType].filter(
    (text): text is string => text !== null && text.trim() !== '' && !saysNothing(text),
  );
  const description = told.length > 0 ? told.join('\n').replaceAll('\r\n', '\n') : null;
  const maker = video.Operator?.trim() ? video.Operator : null;
  const taken = {
    description: lines(LONGEST_DESCRIPTION).safeParse(description).data ?? null,
    maker: line(MENTIONED_NAME.max).safeParse(maker).data ?? null,
  };
  return {
    guid,
    ids: {
      item: oldId(what),
      file: oldId(`${what}/file`),
      speaker: oldId(`${what}/speaker`),
      maker: oldId(`${what}/maker`),
    },
    accountId: Number.isSafeInteger(UserId) && UserId > 0 ? oldAccountId(UserId) : null,
    form: formOfOldApp(VideoType) ?? null,
    file:
      FileName !== null && type !== undefined && fileKindOf(type) === 'sound' && isPlain(FileName)
        ? { name: FileName, type }
        : null,
    age: Number.isInteger(Age) && Age > 0 && Age <= OLDEST ? Age : null,
    speaker: nameIn(video.Subject),
    ...taken,
    isTextLeftOut:
      (description !== null && taken.description === null) ||
      (maker !== null && taken.maker === null),
    place: placeOfOldApp(video.Village ?? '') ?? null,
    day: momentOf(AddedDate) === null ? null : (AddedDate?.slice(0, 10) ?? null),
  };
}

/** A name of which no initials can be shown is none. */
function nameIn(written: string | null): string | null {
  const name = line(MENTIONED_NAME.max).safeParse(written).data;
  return name === undefined || initialsOf(name) === '' ? null : name;
}

/** Whether it is the name of a file, and no way to another folder. */
const isPlain = (name: string): boolean => !/[/\\\0]/u.test(name);

/** What "sha256sum" writes: the sum of each file, and its name. */
export function readChecksums(text: string): ReadonlyMap<string, string> {
  const sums = new Map<string, string>();
  for (const [at, written] of text.split(/\r?\n/u).entries()) {
    if (written === '') continue;
    const [, sum, name] = /^([0-9a-f]{64}) [ *](?:\.\/)?(.+)$/u.exec(written) ?? [];
    if (!sum || !name)
      throw new NotTheExport(`This is not a list of checksums. Look at line ${String(at + 1)}.`);
    sums.set(name, sum);
  }
  return sums;
}
