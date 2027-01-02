import { describe, expect, it } from 'vitest';
import {
  areFilesOf,
  canFileMove,
  FILE_STATES,
  FILE_TYPES,
  fileKindOf,
  FILES_OF,
  fileTypeOf,
  isFilm,
  keptTypeOf,
  LARGEST_FILE,
  MOST_FILES,
  wrongOfFile,
} from './file.ts';
import { ITEM_KINDS } from './item.ts';

describe('the type of a file', () => {
  it('is known by its own name, whatever the file is called', () => {
    for (const type of FILE_TYPES) expect(fileTypeOf({ type, name: 'снимка' })).toBe(type);
    expect(fileTypeOf({ type: 'image/png', name: 'баба.jpg' })).toBe('image/png');
  });

  it.each([
    ['image/jpg', 'image/jpeg'],
    ['audio/x-m4a', 'audio/mp4'],
    ['AUDIO/X-WAV', 'audio/wav'],
    ['audio/ogg; codecs=opus', 'audio/ogg'],
    ['audio/webm;codecs=opus', 'audio/webm'],
    ['application/x-pdf', 'application/pdf'],
  ])('is known as %s too', (type, known) => {
    expect(fileTypeOf({ type, name: '' })).toBe(known);
  });

  it.each([
    ['IMG_0042.HEIC', 'image/heic'],
    ['сватбата на баба.jpeg', 'image/jpeg'],
    ['том 1.част 2.tif', 'image/tiff'],
    ['летопис.pdf', 'application/pdf'],
    ['разговор.opus', 'audio/ogg'],
  ])('is found by the ending of %s', (name, type) => {
    expect(fileTypeOf({ type: '', name })).toBe(type);
    expect(fileTypeOf({ type: 'application/octet-stream', name })).toBe(type);
  });

  it('is a sound, even if the telephone calls it a film', () => {
    expect(fileTypeOf({ type: 'video/mp4', name: 'разговор.m4a' })).toBe('audio/mp4');
  });

  it.each([
    { type: 'video/mp4', name: 'сватба.mp4' },
    { type: 'video/quicktime', name: 'сватба' },
    { type: '', name: 'сватба.MOV' },
    { type: '', name: 'сватба.vob' },
  ])('is a film: %o', (chosen) => {
    expect(fileTypeOf(chosen)).toBe('film');
  });

  it('is not looked for if the name has no ending', () => {
    expect(fileTypeOf({ type: 'audio', name: 'ogg' })).toBeUndefined();
  });

  it.each([
    { type: '', name: 'jpg' },
    { type: '', name: 'снимка' },
    { type: '', name: '' },
    { type: 'text/html', name: 'снимка.html' },
    { type: 'image/svg+xml', name: 'герб.svg' },
  ])('is not known: %o', (chosen) => {
    expect(fileTypeOf(chosen)).toBeUndefined();
  });
});

describe('the files with which an item is sent', () => {
  const photo = { type: 'image/jpeg', size: 1000, state: 'arrived' } as const;

  it('have all arrived', () => {
    expect(areFilesOf('photo', [photo, { ...photo, state: 'ready' }])).toBe(true);
    expect(areFilesOf('photo', [photo, { ...photo, state: 'awaited' }])).toBe(false);
    expect(areFilesOf('photo', [photo, { ...photo, state: 'refused' }])).toBe(false);
  });

  it('are at least one and not too many', () => {
    expect(areFilesOf('photo', [])).toBe(false);
    expect(areFilesOf('photo', [photo, photo])).toBe(true);
    expect(areFilesOf('photo', [photo, photo, photo])).toBe(false);
  });

  it('still fit if the kind of the item has changed', () => {
    expect(areFilesOf('album', [photo])).toBe(true);
    expect(areFilesOf('audio', [photo])).toBe(false);
    expect(areFilesOf('photo', [{ ...photo, size: 51 * 1024 * 1024 }])).toBe(false);
  });

  it('are of a type that we know', () => {
    expect(areFilesOf('photo', [{ ...photo, type: 'image/x-unknown' }])).toBe(false);
    expect(areFilesOf('photo', [{ ...photo, type: 'constructor' }])).toBe(false);
  });
});

describe('a file of an item', () => {
  it('is of a kind that fits', () => {
    const fits = (kind: (typeof ITEM_KINDS)[number]) =>
      [...new Set(FILE_TYPES.filter((type) => !wrongOfFile(kind, { type, size: 1 })))].map(
        fileKindOf,
      );
    expect(new Set(fits('photo'))).toEqual(new Set(['picture']));
    expect(new Set(fits('album'))).toEqual(new Set(['picture']));
    expect(new Set(fits('audio'))).toEqual(new Set(['sound']));
    for (const kind of ['document', 'book', 'map'] as const) {
      expect(new Set(fits(kind))).toEqual(new Set(['picture', 'pdf']));
    }
    expect(wrongOfFile('photo', { type: 'application/pdf', size: 1 })).toBe('type');
  });

  it.each([
    ['photo', 'image/jpeg', 50],
    ['book', 'application/pdf', 500],
    ['audio', 'audio/mpeg', 500],
  ] as const)('of the kind %s and the type %s has at most %i megabytes', (kind, type, most) => {
    const size = most * 1024 * 1024;
    expect(wrongOfFile(kind, { type, size })).toBeUndefined();
    expect(wrongOfFile(kind, { type, size: size + 1 })).toBe('size');
    expect(LARGEST_FILE[fileKindOf(type)]).toBe(size);
  });

  it('is never empty', () => {
    expect(wrongOfFile('photo', { type: 'image/jpeg', size: 1 })).toBeUndefined();
    expect(wrongOfFile('photo', { type: 'image/jpeg', size: 0 })).toBe('size');
  });

  it('is one of a certain number', () => {
    expect(FILES_OF.photo.most).toBe(2);
    expect(ITEM_KINDS.every((kind) => FILES_OF[kind].most <= MOST_FILES)).toBe(true);
    expect(MOST_FILES).toBe(FILES_OF.book.most);
  });
});

describe('a file from the old site', () => {
  it.each([
    ['video-1612.mp4', 'video/mp4'],
    ['Разговор.MOV', 'video/quicktime'],
    ['1612.m4v', 'video/mp4'],
    ['1612.aac', 'audio/aac'],
    ['1612.ogg', 'audio/ogg'],
    ['1612.avi', undefined],
    ['1612.exe', undefined],
    ['1612', undefined],
    ['constructor', undefined],
  ])('of the name "%s" is %s', (name, type) => {
    expect(keptTypeOf(name)).toBe(type);
  });

  it('is a sound for us, also if it is a film', () => {
    expect(fileKindOf('video/mp4')).toBe('sound');
    expect(isFilm('video/quicktime')).toBe(true);
    expect(isFilm('audio/mp4')).toBe(false);
    expect(wrongOfFile('audio', { type: 'video/mp4', size: 1 })).toBeUndefined();
    expect(wrongOfFile('photo', { type: 'video/mp4', size: 1 })).toBe('type');
  });
});

it('goes one way: it arrives, and then it is ready or refused', () => {
  const ways = FILE_STATES.flatMap((from) =>
    FILE_STATES.filter((to) => canFileMove(from, to)).map((to) => `${from} ${to}`),
  );
  expect(ways).toEqual(['awaited arrived', 'arrived ready', 'arrived refused']);
});
