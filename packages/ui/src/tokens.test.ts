import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { contrast } from './colour.ts';
import { tokensCss } from './styles/tokens-css.ts';
import { COLOUR } from './tokens.ts';

describe('contrast', () => {
  it('is 21 between black and white, 1 with itself, and the same both ways', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
    expect(contrast('#d20c07', '#d20c07')).toBe(1);
    expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
    expect(contrast('#ffffff', '#767676')).toBeCloseTo(4.54, 2);
    // Very dark colours are counted differently.
    expect(contrast('#050505', '#000000')).toBeCloseTo(1.03, 2);
  });
});

describe('colours', () => {
  const { ink, inkSoft, link, linkOnPill, success, heading, white } = COLOUR;
  it.each([
    ['text', ink, COLOUR.paperDark, 4.5],
    ['quiet text', inkSoft, COLOUR.paperDark, 4.5],
    ['a link', link, COLOUR.paperDark, 4.5],
    ['good news', success, COLOUR.paperDark, 4.5],
    ['the menu', linkOnPill, COLOUR.paperLight, 4.5],
    ['a button', white, COLOUR.red, 4.5],
    ['a green heading', heading, COLOUR.greenCloth, 4.5],
    // Large text and lines need less.
    ['a red heading', heading, COLOUR.redCloth, 3],
    ['the map', COLOUR.mapBorder, COLOUR.mapFill, 3],
    ['a chosen region', COLOUR.mapBorder, COLOUR.mapActive, 4.5],
  ] as const)('%s can be read', (_, front, back, least) => {
    expect(contrast(front, back)).toBeGreaterThanOrEqual(least);
  });
});

describe('tokens.css', () => {
  it('is what the tokens say', () => {
    const css = readFileSync(new URL('styles/tokens.css', import.meta.url), 'utf8');
    expect(css, 'Run "pnpm tokens".').toBe(tokensCss());
  });
});
