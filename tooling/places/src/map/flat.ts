/** One point of a line, whose numbers stand one after the other: x, y, x, y. */
export const pointAt = (line: Float64Array, n: number): [x: number, y: number] => [
  Number(line[2 * n]),
  Number(line[2 * n + 1]),
];
