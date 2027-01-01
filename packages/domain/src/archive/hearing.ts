import { withoutEgn } from '../privacy/egn.ts';
import { pageText } from './reading.ts';
import { clockOf } from './second.ts';
import { wrongOfSpeech } from './transcript.ts';

/** How much of a recording a program listens to before it writes down what it has heard, in seconds. */
export const HEARD_AT_ONCE = 600;

/** What a program has heard without a pause, with the seconds of the recording where it begins and ends. */
export interface Heard {
  readonly begins: number;
  readonly ends: number;
  readonly text: string;
}

/** A part of a recording to which a program listens, in whole seconds of it. */
export interface PartToHear {
  readonly from: number;
  readonly to: number;
}

/** The part after that which has been heard, or nothing if it was the last one. */
export const partToHear = (heard: number, seconds: number): PartToHear | undefined =>
  heard < seconds ? { from: heard, to: Math.min(heard + HEARD_AT_ONCE, seconds) } : undefined;

/**
 * Where the program goes on: at the last second in which nobody is speaking, so that no word is cut in two. If
 * somebody speaks through half of the part without a pause, it goes on where the part ends.
 */
function quietSecond(heard: readonly Heard[], { from, to }: PartToHear): number {
  for (let second = to - 1; second > (from + to) / 2; second -= 1) {
    if (heard.every(({ begins, ends }) => ends <= second || begins >= second)) return second;
  }
  return to;
}

const lineOf = ({ begins, text }: Heard): readonly string[] => {
  const words = pageText(text).replace(/\n+/gu, ' ');
  return words === '' ? [] : [`${clockOf(Math.floor(begins))} ${words}`];
};

/**
 * Writes what a program has heard in a part of a recording under what it has written down before, each with its time.
 * Says also until which second that goes. Gives nothing if that is more than anybody can say in a recording.
 */
export function writeHeard(
  before: string,
  heard: readonly Heard[],
  part: PartToHear,
  seconds: number,
): { readonly text: string; readonly until: number } | undefined {
  const until = part.to === seconds ? seconds : quietSecond(heard, part);
  const lines = heard.filter(({ begins }) => begins < until).flatMap(lineOf);
  const text = withoutEgn([before, ...lines].filter((line) => line !== '').join('\n'));
  return wrongOfSpeech(text, seconds) ? undefined : { text, until };
}
