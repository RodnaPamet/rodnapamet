import { describe, expect, it } from 'vitest';
import { findings, measure } from '../../tests/memory.ts';
import { provenance } from './provenance.ts';

const REGISTER = 'docs/provenance.md';
const FONT = 'packages/ui/fonts/a.woff2';
const register = (...rows: string[]) =>
  ['# Provenance', '', '| File | Source | Licence |', '| --- | --- | --- |', ...rows].join('\n');

describe('R15 provenance', () => {
  it('accepts files with a source and licence', () => {
    const files = {
      [REGISTER]: register(`| \`${FONT}\` | Google Fonts | OFL-1.1 |`),
      [FONT]: '',
      'src/a.ts': '',
    };
    expect(measure(provenance, files)).toEqual({ inspected: 1, findings: [] });
  });

  it('leaves out the pictures that the browser tests take of our pages', () => {
    const files = { 'apps/web/browser/golden/home-chromium-wide.png': '' };
    expect(measure(provenance, files)).toEqual({ inspected: 0, findings: [] });
  });

  it.each([
    FONT,
    'apps/web/public/a.svg',
    'apps/web/public/tiles/4/9/5.pbf',
    'packages/domain/data/places.json',
    'apps/web/browser/golden/photo.jpg',
    'apps/web/browser/golden/borrowed/a.png',
  ])('finds %s without an entry', (file) => {
    const expected = [{ file, line: 1, excerpt: `no entry in ${REGISTER}` }];
    expect(findings(provenance, { [file]: '' })).toEqual(expected);
    expect(findings(provenance, { [file]: '', [REGISTER]: register() })).toEqual(expected);
  });

  it.each([
    ['an unknown licence', '| Old site | Unknown, ask Ivaylo |', 'licence is unknown'],
    ['no licence', '| Old site | |', 'licence is unknown'],
    ['no source', '| | OFL-1.1 |', 'source is empty'],
  ])('refuses an entry with %s', (_name, rest, problem) => {
    const files = { [REGISTER]: register(`| \`${FONT}\` ${rest}`), [FONT]: '' };
    expect(findings(provenance, files)).toEqual([
      { file: REGISTER, line: 5, excerpt: `${FONT}: ${problem}` },
    ]);
  });

  it.each(['old.png', 'old/'])('refuses an entry for %s, which is gone', (gone) => {
    const files = { [REGISTER]: register(`| \`${gone}\` | Ours | Ours |`), 'older/a.png': '' };
    expect(findings(provenance, files)).toEqual([
      { file: 'older/a.png', line: 1, excerpt: `no entry in ${REGISTER}` },
      { file: REGISTER, line: 5, excerpt: `${gone}: no such file` },
    ]);
  });

  it('accepts one entry for a folder, but not for the folder beside it', () => {
    const files = {
      [REGISTER]: register('| `public/map/` | Natural Earth | Public domain |'),
      'public/map/a.svg': '',
      'public/map/tiles/1.pbf': '',
      'public/maps/b.svg': '',
    };
    expect(findings(provenance, files)).toEqual([
      { file: 'public/maps/b.svg', line: 1, excerpt: `no entry in ${REGISTER}` },
    ]);
  });
});
