/**
 * The small task that a device gets when somebody asks suspiciously often: find a number for which the
 * hash of the challenge and the number begins with enough zeros. It takes a device a moment and a
 * person nothing, it tells nobody anything about either, and a thousand tries cost a thousand moments.
 */
export interface Task {
  /** Is ours, and good for one request. */
  readonly challenge: string;
  /** With how many zeros the hash has to begin. One more makes the task twice as long. */
  readonly zeros: number;
}

/** The header in which the same request comes once more, now with the answer. */
export const TASK_ANSWER = 'task-answer';

/** Whether an answer is right. This is quick, unlike finding one. */
export const isSolved = (answer: string, zeros: number): boolean =>
  Math.clz32(beginningOfHash(answer)) >= zeros;

/** Finds the answer. Every now and then it lets the device do something else, so a page stays alive. */
export async function solveTask({ challenge, zeros }: Task): Promise<string> {
  for (let number = 0; ;) {
    const pause = Date.now() + 12;
    while (Date.now() < pause) {
      for (const end = number + 100; number < end; number++) {
        const answer = `${challenge}.${number}`;
        if (isSolved(answer, zeros)) return answer;
      }
    }
    await new Promise((goOn) => {
      setTimeout(goOn);
    });
  }
}

const primes = Array.from({ length: 311 }, (_, index) => index + 2).filter((number, _, all) =>
  all.every((smaller) => smaller >= number || number % smaller !== 0),
);
/** SHA-256 begins with such numbers: 32 binary digits of a root, after the point. */
const digits = (root: number) => ((root % 1) * 2 ** 32) | 0;
type Eight = [number, number, number, number, number, number, number, number];
const START = primes.slice(0, 8).map((prime) => digits(Math.sqrt(prime))) as Eight;
const ROUNDS = Int32Array.from(primes, (prime) => digits(Math.cbrt(prime)));

const words = new DataView(new ArrayBuffer(4 * ROUNDS.length));
const turn = (word: number, by: number) => (word >>> by) | (word << (32 - by));

/**
 * The first 32 bits of the SHA-256 of a short text: at most 55 characters, and no Cyrillic ones. The
 * browser has a function for it, but that is made for whole files and takes many times longer here.
 */
export function beginningOfHash(text: string): number {
  for (let at = 0; at < 64; at++) words.setUint8(at, text.charCodeAt(at));
  words.setUint8(text.length, 0x80);
  words.setUint8(62, text.length >> 5);
  words.setUint8(63, text.length << 3);
  for (let at = 64; at < words.byteLength; at += 4) {
    const [near, far] = [words.getInt32(at - 8), words.getInt32(at - 60)];
    const mixed =
      (turn(near, 17) ^ turn(near, 19) ^ (near >>> 10)) +
      (turn(far, 7) ^ turn(far, 18) ^ (far >>> 3));
    words.setInt32(at, mixed + words.getInt32(at - 64) + words.getInt32(at - 28));
  }
  let [a, b, c, d, e, f, g, h] = START;
  const first = a;
  ROUNDS.forEach((round, index) => {
    const sum = turn(e, 6) ^ turn(e, 11) ^ turn(e, 25);
    const one = (h + sum + ((e & f) ^ (~e & g)) + round + words.getInt32(4 * index)) | 0;
    const other = (turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c));
    [h, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + other) | 0];
  });
  return (first + a) | 0;
}
