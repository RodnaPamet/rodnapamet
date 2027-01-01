import { clockOf, pageText, speechFrom, type WrongSpeech, wrongOfSpeech } from '@rodnapamet/domain';
import { filled } from '../../forms/filled.ts';
import { beginningOf } from '../../texts/words.ts';
import { put } from '../draft.ts';
import type { Keep } from '../questions/Step.tsx';
import type { Part } from './interview.ts';

/** What is said in the files, each by the number of its file. */
export type Spoken = Readonly<Record<string, string>>;

/**
 * What is wrong in a text as we would keep it, with the beginning of the line in which it is.
 */
export function mistakeIn(
  text: string,
  { seconds }: Pick<Part, 'seconds'>,
  texts: Readonly<Record<WrongSpeech['why'], string>>,
): string | undefined {
  const kept = pageText(text);
  const wrong = wrongOfSpeech(kept, seconds);
  if (!wrong) return undefined;
  return filled(texts[wrong.why], { line: beginningOf(kept, wrong.line) });
}

/** Writes the time where somebody is typing. A time stands only at the beginning of a line. */
export function putTime(area: HTMLTextAreaElement, second: number) {
  const before = area.value.slice(0, area.selectionStart);
  const begins = before === '' || before.endsWith('\n') ? '' : '\n';
  area.setRangeText(`${begins}${clockOf(second)} `, area.selectionStart, area.selectionEnd, 'end');
}

/** What is said, from a file with subtitles or only text. Older ones in Bulgarian are often not in UTF-8. */
export function speechIn(file: BufferSource): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(file);
  } catch {
    text = new TextDecoder('windows-1251').decode(file);
  }
  return speechFrom(text);
}

/** Keeps the texts one after another. "path" has "{file}" in it. */
export const speechKeeperOf =
  (path: string, onKept: (file: string, text: string) => void): Keep<Spoken> =>
  async (changes) => {
    for (const [file, text = ''] of Object.entries(changes)) {
      const answer = await put(path.replace('{file}', file), { text }, () => {
        onKept(file, text);
      });
      if (typeof answer === 'object') return { wrong: [file] };
      if (answer !== 'kept') return answer;
    }
    return 'kept';
  };
