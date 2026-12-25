import { VectorTile } from '@mapbox/vector-tile';
import { type Catalogue, type CatalogueAbroad, onFlatMap } from '@rodnapamet/domain';
import { MAP_COLOUR } from '@rodnapamet/ui/map-look';
import { gunzipSync } from 'node:zlib';
import { PbfReader } from 'pbf';
import { describe, expect, it } from 'vitest';
import { filesOf } from '../../src/map/files.ts';
import { type Part, stillOf } from '../../src/map/still.ts';
import { tilesOf } from '../../src/map/tiles.ts';
import { FRAME, smallGround } from './small.ts';

const read = (bytes: Uint8Array) => new VectorTile(new PbfReader(bytes));
const ZOOMS = { first: 4, last: 6 };

describe('the tiles', () => {
  const tiles = () => tilesOf(smallGround(), FRAME, ZOOMS);
  const nameOf = ({ zoom, column, row }: { zoom: number; column: number; row: number }) =>
    [zoom, column, row].join('/');

  it('are all that touch the frame, at every zoom', () => {
    expect(tiles().map(nameOf)).toEqual(['4/9/5', '5/18/11', '6/36/23', '6/37/23']);
  });

  it('hold what lies there, with the names that the style asks for', () => {
    const [first] = tiles();
    const { layers } = read(first?.bytes ?? new Uint8Array());
    expect(Object.keys(layers).toSorted()).toEqual(['area', 'border', 'lake', 'land', 'river']);
    const area = layers['area'];
    const found = Array.from({ length: area?.length ?? 0 }, (_, n) => area?.feature(n));
    expect(found.map((feature) => feature?.properties)).toContainEqual({
      region: 'BGS',
      municipality: 'BGS02',
    });
    // It lies between 27 and 28 degrees east, and between 41 and 42 degrees north.
    const shape = found
      .find((feature) => feature?.properties['municipality'] === 'BGS02')
      ?.toGeoJSON(9, 5, 4).geometry;
    const numbers = shape && 'coordinates' in shape ? shape.coordinates.flat(3) : [];
    const along = (first: number) => numbers.filter((_, n) => n % 2 === first);
    const [west, east] = [Math.min(...along(0)), Math.max(...along(0))];
    const [south, north] = [Math.min(...along(1)), Math.max(...along(1))];
    expect(west).toBeCloseTo(27, 1);
    expect(south).toBeCloseTo(41, 1);
    expect(east).toBeCloseTo(28, 1);
    expect(north).toBeCloseTo(42, 1);
  });

  it('are there where only the sea is, with nothing in them', () => {
    const sea = tilesOf(smallGround(), [34, 41, 35, 42], { first: 6, last: 6 });
    expect(sea.map(({ bytes }) => bytes.length)).toEqual([0]);
  });
});

describe('a still picture', () => {
  const inBurgas = [
    { latitude: 41.5, longitude: 26.5 },
    { latitude: 41.5, longitude: 27.5 },
    // Nobody could tell it from the one before.
    { latitude: 41.5001, longitude: 27.5001 },
  ];
  /** The parts of the picture with this colour, as a list of what they draw. */
  const partsWith = (picture: string, colour: string) =>
    picture
      .split('\n')
      .filter((line) => line.includes(`"${colour}"`))
      .map((line) => line.slice(line.indexOf(' d="') + 4, line.lastIndexOf('"')));
  const dotsIn = (path = '') => path.split('h0').length - 1;

  it('shows the region in its own colour, with its places and the borders within it', () => {
    const { picture } = stillOf(smallGround(), { region: 'BGS', places: inBurgas });
    expect(picture).toMatch(/^<svg xmlns="[^"]+" viewBox="0 200 1200 800"/u);
    expect(partsWith(picture, MAP_COLOUR.chosen)).toHaveLength(1);
    expect(dotsIn(partsWith(picture, MAP_COLOUR.place)[0])).toBe(2);
    expect(partsWith(picture, MAP_COLOUR.town)).toEqual([]);
    const [within = ''] = partsWith(picture, MAP_COLOUR.border);
    expect(within).toMatch(/^M\d+ \d+l/u);
  });

  it('shows a land without borders of its own, and its places like towns', () => {
    const { picture } = stillOf(smallGround(), {
      places: [
        { latitude: 43.5, longitude: 26.5 },
        { latitude: 44.5, longitude: 27.5 },
      ],
    });
    expect(partsWith(picture, MAP_COLOUR.chosen)).toEqual([]);
    expect(partsWith(picture, MAP_COLOUR.border)).toHaveLength(1);
    expect(picture).not.toContain('undefined');
    expect(dotsIn(partsWith(picture, MAP_COLOUR.town)[0])).toBe(2);
  });

  it('keeps the places within the part that a telephone shows', () => {
    const { picture } = stillOf(smallGround(), {
      places: [
        { latitude: 41, longitude: 24 },
        { latitude: 41, longitude: 30 },
      ],
    });
    const [path = ''] = partsWith(picture, MAP_COLOUR.town);
    expect(path).toBe('m210 600h0m780 0h0');
  });

  it('tells which part of the world it shows, so that a mark can be put on it', () => {
    const places = [
      { latitude: 41, longitude: 24 },
      { latitude: 41, longitude: 30 },
    ];
    const { part } = stillOf(smallGround(), { places });
    const [x, y] = onFlatMap({ latitude: 41, longitude: 24 });
    expect((x - part.left) / part.width).toBeCloseTo(210 / 1200, 6);
    expect((y - part.top) / part.height).toBeCloseTo(0.5, 6);
  });

  it('shows one place with the land around it, and cannot show none', () => {
    const { picture } = stillOf(smallGround(), { places: [{ latitude: 44, longitude: 24.4 }] });
    expect(partsWith(picture, MAP_COLOUR.town)).toEqual(['m600 600h0']);
    expect(() => stillOf(smallGround(), { places: [] })).toThrow('nothing to show');
  });
});

describe('the files of the map', () => {
  const settlement = (id: number, municipality: string, status: 'existing' | 'merged') => ({
    id,
    name: 'Място',
    nameLatin: 'Myasto',
    kind: 'village',
    status,
    municipality,
    latitude: 41.2 + id / 10,
    longitude: 26.5,
  });
  const catalogue = {
    regions: [{ code: 'BGS', slug: 'burgas' }],
    settlements: [
      settlement(1, 'BGS01', 'existing'),
      settlement(2, 'BGS02', 'existing'),
      settlement(3, 'BGS02', 'merged'),
      settlement(4, 'VAR01', 'existing'),
    ],
  } as unknown as Catalogue;
  const abroad = {
    lands: [{ id: 'besarabiya' }, { id: 'banat' }],
    areas: [
      { id: 'MD1', land: 'besarabiya' },
      { id: 'RO1', land: 'banat' },
    ],
    settlements: [
      { id: 10_001, area: 'MD1', latitude: 44, longitude: 27 },
      { id: 10_002, area: 'MD1', latitude: 44.5, longitude: 27.2 },
      { id: 10_003, area: 'RO1', latitude: 44.2, longitude: 24.4 },
    ],
  } as unknown as CatalogueAbroad;
  const files = () => filesOf(smallGround(), { catalogue, abroad, frame: FRAME, zooms: ZOOMS });

  it('are compressed tiles, and a picture for every region and land', () => {
    const found = files();
    expect(found.map(({ name }) => name).filter((name) => !name.startsWith('tiles/'))).toEqual([
      'still/region/burgas.svg',
      'still/land/besarabiya.svg',
      'still/land/banat.svg',
      'still/parts.json',
    ]);
    const tile = found.find(({ name }) => name === 'tiles/4/9/5.pbf');
    expect(read(gunzipSync(tile?.bytes ?? '')).layers).toHaveProperty('land');
  });

  it('show the places that are there today, each where it belongs', () => {
    const dots = files()
      .filter(({ name }) => name.endsWith('.svg'))
      .map(({ bytes }) => Buffer.from(bytes).toString().split('h0').length - 1);
    expect(dots).toEqual([2, 2, 1]);
  });

  it('list the part of the map that each picture shows, on a line of its own', () => {
    const list = Buffer.from(files().at(-1)?.bytes ?? '').toString();
    expect(list.split('\n')).toHaveLength(6);
    const parts = JSON.parse(list) as Record<string, Part>;
    expect(Object.keys(parts)).toEqual(['region/burgas', 'land/besarabiya', 'land/banat']);
    // One place alone, so it is in the middle of the smallest picture.
    const banat = parts['land/banat'];
    expect(banat).toMatchObject({ width: 0.001, height: 0.000666667 });
    expect(banat?.left).toBeCloseTo(24.4 / 360 + 0.5 - 0.0005, 8);
  });
});
