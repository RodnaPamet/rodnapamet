import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { NAME_LANGUAGES } from '../orthography/sound.ts';
import { OTHER_NAME_KINDS } from './corrections.ts';
import { canBeNameOf } from './names.ts';
import { kindsOfNames, readPoint, writePoint } from './written.ts';

/** A name in the letters of each language. */
const NAMES = {
  ...{ bg: 'Блаца', mk: 'Блаца', sr: 'Блаца', uk: 'Блаца', el: 'Οξυά' },
  ...{ tr: 'Blaca', ro: 'Blaca', sq: 'Blaca' },
};

describe('kindsOfNames', () => {
  it('has older and local names in Bulgaria, and names in other languages', () => {
    expect(kindsOfNames(null)).toEqual([
      { kind: 'former', language: 'bg' },
      { kind: 'local', language: 'bg' },
      ...['tr', 'el', 'ro', 'mk', 'sr', 'uk', 'sq'].map((language) => ({
        kind: 'foreign',
        language,
      })),
    ]);
  });

  it('has them abroad in the language of the state as well', () => {
    expect(kindsOfNames('el').slice(0, 5)).toEqual([
      { kind: 'former', language: 'bg' },
      { kind: 'local', language: 'bg' },
      { kind: 'former', language: 'el' },
      { kind: 'local', language: 'el' },
      { kind: 'foreign', language: 'tr' },
    ]);
  });

  it.each([null, ...NAME_LANGUAGES.filter((language) => language !== 'bg')])(
    'holds just what a place can be called where the state writes %s',
    (state) => {
      const place = { name: 'Загоричани', ...(state && { language: state }) };
      const all = OTHER_NAME_KINDS.flatMap((kind) =>
        NAME_LANGUAGES.map((language) => ({ kind, language })),
      );
      const possible = all.filter(({ kind, language }) =>
        canBeNameOf(place, { kind, language, name: NAMES[language] }, 2026),
      );
      const offered = kindsOfNames(state);
      expect(offered).toHaveLength(possible.length);
      expect(offered).toEqual(expect.arrayContaining(possible));
    },
  );
});

describe('readPoint', () => {
  it.each([
    '42.8667, 25.4833',
    '42.8667,25.4833',
    '42.8667 25.4833',
    '42.8667   25.4833',
    '42,8667 25,4833',
    '42,8667, 25,4833',
    '42,8667,25,4833',
    '42.8667; 25.4833',
    '42.8667 ,  25.4833',
    '42.8667°, 25.4833°',
    '  42.86670, 25.483301234567 ',
  ])('understands "%s"', (written) => {
    expect(readPoint(written)).toEqual({ latitude: 42.8667, longitude: 25.4833 });
  });

  it.each([
    '',
    'до реката',
    '42.8667',
    '42, 25',
    '42.8667, 25',
    '142.8667, 25.4833',
    '42.8667, 125.4833',
    '42.866725.4833',
    'на 42.8667, 25.4833',
    '42.8667, 25.4833, 300',
    '-42.8667, 25.4833',
  ])('does not take "%s" for a place', (written) => {
    expect(readPoint(written)).toBeUndefined();
  });

  it('keeps a place to the metre', () => {
    expect(readPoint('42.866654321, 25.483356789')).toEqual({
      latitude: 42.86665,
      longitude: 25.48336,
    });
  });

  it('reads what writePoint wrote, to ten metres', async () => {
    const degrees = fc.double({ min: 10, max: 60, noNaN: true });
    await fc.assert(
      fc.property(degrees, degrees, (latitude, longitude) => {
        const read = readPoint(writePoint({ latitude, longitude }));
        expect(read?.latitude).toBeCloseTo(latitude, 3);
        expect(read?.longitude).toBeCloseTo(longitude, 3);
      }),
    );
  });
});

it('writes a place with four digits, also where they are zero', () => {
  expect(writePoint({ latitude: 42.9, longitude: 25.483349 })).toBe('42.9000, 25.4833');
});
