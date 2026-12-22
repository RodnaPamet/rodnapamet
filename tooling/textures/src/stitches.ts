/** Cross-stitch patterns: each cell is one stitch. Styles colour them, so they are drawn in black. */
export type Pattern = (column: number, row: number) => boolean;

/** Joined to copies of itself it is a border of rhombuses. */
const BORDER = [
  '...##...',
  '..####..',
  '.##..##.',
  '##.##.##',
  '##.##.##',
  '.##..##.',
  '..####..',
  '...##...',
];

export const BORDER_SIZE = BORDER.length;
export const border: Pattern = (column, row) => BORDER[row]?.[column] === '#';

export const STAR_SIZE = 23;

/** The eight-pointed star of our embroideries, with a small square between every two points. */
export const star: Pattern = (column, row) => {
  const middle = (STAR_SIZE - 1) / 2;
  const across = Math.abs(column - middle);
  const down = Math.abs(row - middle);
  const long = Math.max(across, down);
  const short = Math.min(across, down);
  const ray = long - short >= 1 && long - short <= 5 && short >= 1 && short <= 5;
  const square = long <= 9 && short >= 8;
  return ray || square;
};

export function toSvg(size: number, pattern: Pattern): Buffer {
  const stitches: string[] = [];
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const place = `${String(column * 10 + 0.5)} ${String(row * 10 + 0.5)}`;
      if (pattern(column, row)) stitches.push(`M${place}h9v9h-9z`);
    }
  }
  const side = String(size * 10);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${side} ${side}"><path d="${stitches.join('')}"/></svg>\n`,
  );
}
