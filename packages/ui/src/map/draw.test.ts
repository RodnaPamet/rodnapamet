// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest';
import { drawMap, frameOf } from './draw.ts';
import { MAP_FRAME } from './look.ts';
import { isPicked, LAYER } from './style.ts';

type Heard = (event: unknown) => void;

/** What the library is told, instead of a map that jsdom could not draw. */
const { library, told, heard, found } = vi.hoisted(() => {
  const told: unknown[][] = [];
  const heard = new Map<string, Heard>();
  const found: { properties: object }[] = [];
  const note =
    (name: string) =>
    (...words: unknown[]) => {
      told.push([name, ...words]);
    };
  class FakeMap {
    canvas = document.createElement('canvas');
    touchZoomRotate = { disableRotation: note('no turning by hand') };
    keyboard = { disableRotation: note('no turning by key') };
    easeTo = note('ease');
    zoomIn = note('in');
    zoomOut = note('out');
    setFilter = note('filter');
    remove = note('remove');
    constructor(options: object) {
      told.push(['map', options]);
    }
    on(name: string, listener: Heard) {
      heard.set(name, listener);
    }
    once = () => Promise.resolve();
    getCanvas = () => this.canvas;
    queryRenderedFeatures = (...words: unknown[]) => {
      told.push(['look', ...words]);
      return found;
    };
    getSource = () => ({ getClusterExpansionZoom: () => Promise.resolve(8) });
  }
  return { library: { Map: FakeMap, setWorkerUrl: note('worker') }, told, heard, found };
});
vi.mock('maplibre-gl', () => library);

const VIDIN = { id: '1', name: 'Видин', longitude: 22.87, latitude: 43.99, isTown: true };
const LOM = { id: '2', name: 'Лом', longitude: 23.24, latitude: 43.82, isTown: true };

const onPick = vi.fn();
const fonts = { load: vi.fn(() => Promise.resolve([])) };

const draw = () =>
  drawMap({
    box: document.body,
    tiles: '/map/{z}/{x}/{y}.pbf',
    label: 'Карта на Видин',
    content: Promise.resolve({ places: [VIDIN, LOM], first: [VIDIN, LOM], chosen: ['VID09'] }),
    onPick,
  });

const click = (point = { x: 100, y: 50 }) =>
  heard.get('click')?.({ point, lngLat: 'where it was touched' });

const eased = () => told.filter(([name]) => name === 'ease').map(([, where]) => where);

beforeEach(() => {
  told.length = 0;
  found.length = 0;
  onPick.mockClear();
  Object.assign(document, { fonts });
});

it('frames the places that come first, or everything when there are none', () => {
  expect(frameOf([VIDIN, LOM])).toEqual([22.87, 43.82, 23.24, 43.99]);
  expect(frameOf([])).toEqual([...MAP_FRAME]);
});

it('draws with a worker, tiles and letters of our own', async () => {
  await draw();
  const [, worker] = told.find(([name]) => name === 'worker') ?? [];
  expect(worker).toMatch(/maplibre-gl-worker\.mjs$/u);
  expect(told.find(([name]) => name === 'map')?.[1]).toMatchObject({
    container: document.body,
    bounds: [22.87, 43.82, 23.24, 43.99],
    locale: { 'Map.Title': 'Карта на Видин' },
    style: { sources: { ground: { tiles: [`${window.location.origin}/map/{z}/{x}/{y}.pbf`] } } },
  });
  expect(fonts.load).toHaveBeenCalledWith(expect.stringMatching(/^20px '.+'$/u), 'AА');
});

it('tells which place was touched, a finger wide, and brings it to the middle', async () => {
  await draw();
  found.push({ properties: { id: '1' } });
  click();
  expect(onPick).toHaveBeenLastCalledWith('1');
  expect(eased()).toEqual([{ center: 'where it was touched' }]);
  expect(told.find(([name]) => name === 'look')?.[1]).toEqual([
    [90, 40],
    [110, 60],
  ]);
});

it('opens a cluster far enough for it to fall apart', async () => {
  await draw();
  found.push({ properties: { cluster_id: 7 } });
  click();
  expect(onPick).toHaveBeenLastCalledWith(undefined);
  await vi.waitFor(() => {
    expect(eased()).toEqual([{ center: 'where it was touched', zoom: 8 }]);
  });
});

it('picks nothing between the places, and stays where it is', async () => {
  await draw();
  click();
  expect(onPick).toHaveBeenLastCalledWith(undefined);
  expect(eased()).toEqual([]);
});

it('shows a hand over what can be touched', async () => {
  const map = await draw();
  const move = heard.get('mousemove');
  found.push({ properties: { id: '1' } });
  move?.({ point: { x: 1, y: 1 } });
  found.length = 0;
  move?.({ point: { x: 1, y: 1 } });
  map.closer();
  map.farther();
  map.pick('1');
  map.remove();
  expect(told.slice(-4)).toEqual([
    ['in'],
    ['out'],
    ['filter', LAYER.picked, isPicked('1')],
    ['remove'],
  ]);
});
