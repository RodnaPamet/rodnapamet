import { pageText } from './reading.ts';
import { clockOf } from './second.ts';

/** What somebody says in a moment of a recording, as files with subtitles have it. */
interface Caption {
  readonly from: number;
  readonly text: string;
  /** Whether somebody else begins to speak. */
  readonly isOther: boolean;
}

const ARROW = '-->';
const BEGIN = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,]\d{1,3}\s*-->/u;
/** Who speaks, as WebVTT tells it. */
const VOICE = /<v(?:\.[^\s>]*)?\s+([^>]*)>/u;
/** Where the words stand on the screen. It goes first, or a mark could come together when it is gone. */
const PLACES = /\{\\[^}]*\}/gu;
/** Somebody has forgotten to end the last one: it goes up to the end of the line, as in WebVTT. */
const MARKS = /<[^>]*>|<\/?[a-z][^>]*$/giu;
/** In a caption with what two people say, each begins with it. */
const DASH = /^\s*[-–—]\s*/u;
const SIGNS: Readonly<Record<string, string>> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&nbsp;': ' ',
};

/** Captions are as short as what fits on a screen. A line of ours holds what one reads in one go. */
const LINE_SECONDS = 20;
const END = /[.!?…]["“”»)]?$/u;

const onlyText = (line: string): string =>
  line
    .replace(PLACES, '')
    .replace(MARKS, '')
    .replace(/&(?:amp|lt|gt|quot|nbsp);/gu, (sign) => SIGNS[sign] ?? sign)
    .trim();

function captionsIn(file: string): readonly Caption[] {
  let speaking: string | undefined;
  let last: string | undefined;
  return file.split(/\n\s*\n/u).flatMap((block) => {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => BEGIN.test(line));
    if (at === -1) return [];
    const [, hours = '0', minutes = '0', seconds = '0'] = BEGIN.exec(lines[at] ?? '') ?? [];
    const from = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
    return lines.slice(at + 1).flatMap((line): Caption[] => {
      speaking = VOICE.exec(line)?.[1] ?? speaking;
      const text = onlyText(line);
      if (text === '') return [];
      const isOther = DASH.test(text) || (last !== undefined && speaking !== last);
      last = speaking;
      return [{ from, text: text.replace(DASH, ''), isOther }];
    });
  });
}

/**
 * The text of a recording from a file, as somebody would write it down: SubRip, WebVTT, or only text. It does not say
 * who speaks, because nobody's name shall come into the archive with a file. Whoever speaks next begins with a dash.
 */
export function speechFrom(file: string): string {
  const text = file.replace(/\r\n?/gu, '\n');
  if (!text.includes(ARROW)) return pageText(text);
  const lines: { readonly from: number; text: string }[] = [];
  for (const { from, text: said, isOther } of captionsIn(text).toSorted(
    (one, other) => one.from - other.from,
  )) {
    const line = lines.at(-1);
    if (line && !isOther && from - line.from < LINE_SECONDS && !END.test(line.text)) {
      line.text += ` ${said}`;
    } else lines.push({ from, text: isOther ? `– ${said}` : said });
  }
  return pageText(lines.map(({ from, text: said }) => `${clockOf(from)} ${said}`).join('\n'));
}
