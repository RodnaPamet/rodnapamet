/**
 * What is left of a sound without its vowels, and with one letter for all that people mix up:
 * "Благувград" and "Благоевгарт" have the same bones, "Копривчица" and "Копривщица" too.
 */
export function bonesOf(sound: string): string {
  return sound
    .replace(/dzh|sht|[csz]h/gu, 'x')
    .replace(/^[aeiou]/u, 'a')
    .replace(/(?<!^)[aeiou]/gu, '')
    .replace(/[bdgvz]/gu, (letter) => DEAF[letter] ?? letter);
}

const DEAF: Readonly<Record<string, string>> = { b: 'p', d: 't', g: 'k', v: 'f', z: 's' };

/** In shorter ones too many have the same. */
export const FEWEST_BONES = 3;

/** In a shorter name one other letter makes another name. */
export const SHORTEST_WITH_MISTAKE = 4;

/**
 * The sound itself, and what it is without any one of its letters. Two sounds have one of these in
 * common whenever a single mistake lies between them, so a database can find one by the other.
 */
export function withoutOne(sound: string): string[] {
  if (sound.length < SHORTEST_WITH_MISTAKE) return [sound];
  return [
    ...new Set([sound, ...Array.from(sound, (_, at) => sound.slice(0, at) + sound.slice(at + 1))]),
  ];
}

/** Letters to put in, leave out, change, or swap with the next one, until one is the other. */
export function mistakesBetween(one: string, other: string): number {
  let earlier: number[] = [];
  let before = Array.from({ length: other.length + 1 }, (_, at) => at);
  for (const [row, letter] of [...one].entries()) {
    const now = [row + 1];
    for (const [at, wanted] of [...other].entries()) {
      const isSwapped = letter === other[at - 1] && wanted === one[row - 1];
      now.push(
        Math.min(
          (before[at + 1] ?? 0) + 1,
          (now[at] ?? 0) + 1,
          (before[at] ?? 0) + (letter === wanted ? 0 : 1),
          isSwapped ? (earlier[at - 1] ?? 0) + 1 : Infinity,
        ),
      );
    }
    earlier = before;
    before = now;
  }
  return before.at(-1) ?? 0;
}
