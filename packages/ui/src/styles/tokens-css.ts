import { COLOUR, LINE_HEIGHT, SHADOW, SPACE, TEXT_SIZE } from '../tokens.ts';

const ROOT_SIZE = 16;
const dashed = (name: string) => name.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`);
const px = (value: number) => `${value}px`;
/** Follows the text size that the reader has set. */
const rem = (value: number) => `${Number((value / ROOT_SIZE).toFixed(4))}rem`;

export function tokensCss(): string {
  const groups: [string, Record<string, string>][] = [
    ['colour', COLOUR],
    ['text', mapValues(TEXT_SIZE, rem)],
    // A small number is a multiple of the text size, a large one is a height in pixels.
    ['line', mapValues(LINE_HEIGHT, (value) => (value < 4 ? String(value) : rem(value)))],
    ['space', mapValues(SPACE, px)],
    ['shadow', SHADOW],
  ];
  const lines = groups.flatMap(([group, values]) =>
    Object.entries(values).map(([name, value]) => `  --rp-${group}-${dashed(name)}: ${value};`),
  );
  return `/* Written by "pnpm tokens" from src/tokens.ts. Do not edit. */\n:root {\n${lines.join('\n')}\n}\n`;
}

function mapValues(values: Record<string, number>, change: (value: number) => string) {
  return Object.fromEntries(Object.entries(values).map(([name, value]) => [name, change(value)]));
}
