import { expect, it } from 'vitest';
import { isPicked, LAYER, PLACES, styleOfMap } from './style.ts';

const VIDIN = { id: '1', name: 'Видин', longitude: 22.87, latitude: 43.99, isTown: true };

const style = styleOfMap({
  tiles: 'https://example.org/{z}/{x}/{y}.pbf',
  places: [VIDIN],
  chosen: ['VID09'],
});

it('takes the ground from our tiles, and the places from what it is given', () => {
  expect(style.sources['ground']).toMatchObject({ tiles: ['https://example.org/{z}/{x}/{y}.pbf'] });
  expect(style.sources[PLACES]).toMatchObject({
    data: {
      features: [
        {
          geometry: { type: 'Point', coordinates: [22.87, 43.99] },
          properties: { id: '1', name: 'Видин', isTown: true },
        },
      ],
    },
  });
  // Letters or pictures from another address would tell somebody else who looks at which place.
  expect(style.glyphs).toBeUndefined();
  expect(style.sprite).toBeUndefined();
});

it('colours what was chosen, and gives nobody the ring', () => {
  const area = style.layers.find(({ id }) => id === 'area');
  expect(JSON.stringify(area)).toContain('["VID09"]');
  expect(style.layers.find(({ id }) => id === LAYER.picked)).toMatchObject({ filter: isPicked() });
  expect(isPicked('1')).toEqual(['==', ['get', 'id'], '1']);
});

it('writes the numbers last, because the last layer gets its place first', () => {
  expect(style.layers.map(({ id }) => id).slice(-2)).toEqual(['name', 'count']);
});
