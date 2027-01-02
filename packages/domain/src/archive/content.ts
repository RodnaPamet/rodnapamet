import { fileKindOf, isFilm, type FileFault, type FileType, type KeptType } from './file.ts';

/** How many bytes from the beginning of a file tell what it is. */
export const HEAD_SIZE = 4096;

type Found = FileType | 'film' | undefined;

/** The first letters of a file, one letter for each byte, and what they mean. */
const BEGINNINGS: readonly (readonly [string, Found | ((head: string) => Found)])[] = [
  ['\xFF\xD8\xFF', 'image/jpeg'],
  ['\x89PNG\r\n\x1A\n', 'image/png'],
  ['II*\0', 'image/tiff'],
  ['MM\0*', 'image/tiff'],
  ['II+\0', 'image/tiff'],
  ['MM\0+', 'image/tiff'],
  ['fLaC', 'audio/flac'],
  ['#!AMR', 'audio/amr'],
  ['ADIF', 'audio/aac'],
  // A title and a picture of the cover, before the sound itself.
  ['ID3', 'audio/mpeg'],
  ['RIFF', inPieces],
  ['RF64', inPieces],
  ['OggS', (head) => (head.includes('theora') ? 'film' : 'audio/ogg')],
  ['\x1A\x45\xDF\xA3', inMatroska],
  ['FLV\x01', 'film'],
  ['\0\0\x01\xBA', 'film'],
  ['\0\0\x01\xB3', 'film'],
];

/**
 * What a file is, whatever its name and its sender say. Nothing if it is none of the types that we take.
 *
 * Telephones write sounds and films into the same kind of file, "mp4". Unless it says at the beginning that
 * it is a film, we take it for a sound here, and the program that reads the sound finds the pictures.
 */
export function typeOfContent(beginning: Uint8Array): Found {
  const head = String.fromCharCode(...beginning.subarray(0, HEAD_SIZE));
  const known = BEGINNINGS.find(([letters]) => head.startsWith(letters));
  if (known) return typeof known[1] === 'function' ? known[1](head) : known[1];
  if (head.startsWith('ftyp', 4)) return inBoxes(head);
  if (['moov', 'mdat', 'wide'].some((box) => head.startsWith(box, 4))) return 'film';
  if ([0, 188, 376].every((packet) => head[packet] === 'G')) return 'film';
  // Readers of such files look for the word in the first 1024 bytes, because some programs write before it.
  if (head.slice(0, 1024).includes('%PDF-')) return 'application/pdf';
  return inFrames(beginning);
}

function inPieces(head: string): Found {
  const holds = { WAVE: 'audio/wav', WEBP: 'image/webp', 'AVI ': 'film' } as const;
  return Object.entries(holds).find(([name]) => head.startsWith(name, 8))?.[1];
}

function inMatroska(head: string): Found {
  if (/matroska|V_(?:VP|AV1|MPEG|MS|THEORA)/u.test(head)) return 'film';
  return head.includes('webm') ? 'audio/webm' : undefined;
}

/** A file in boxes names the programs that it is written for, each with four letters. */
function inBoxes(head: string): Found {
  const length = head.charCodeAt(2) * 256 + head.charCodeAt(3);
  const programs = [head.slice(8, 12), ...(head.slice(16, length).match(/.{4}/gsu) ?? [])];
  const isFor = (names: string) => names.split(',').some((name) => programs.includes(name));
  if (isFor('heic,heix,heim,heis,hevc,hevx,hevm,hevs')) return 'image/heic';
  if (isFor('avif,avis')) return undefined;
  if (isFor('mif1,msf1')) return 'image/heif';
  if (isFor('M4A ,M4B ')) return 'audio/mp4';
  return isFor('qt  ,M4V ,M4VP,M4VH,avc1') ? 'film' : 'audio/mp4';
}

/** Sound without any beginning: one short frame after the other, each with eleven bits that are 1. */
function inFrames([first = 0, second = 0, third = 0]: Uint8Array): Found {
  if (first !== 0xff) return undefined;
  if ((second & 0b1111_0110) === 0b1111_0000) return 'audio/aac';
  const layer = (second & 0b110) >> 1;
  const isFrame =
    second >> 5 === 0b111 &&
    (second & 0b1_1000) !== 0b1000 &&
    (layer === 1 || layer === 2) &&
    third >> 4 !== 0b1111 &&
    (third & 0b1100) !== 0b1100;
  return isFrame ? 'audio/mpeg' : undefined;
}

/**
 * Compares a file with what it was announced as. Many photographs have the wrong ending in their name, and
 * nobody has to repair that: then we write down what it really is. But whoever sends a text as a photograph
 * has chosen the wrong file. A film from the old site stays a film, also where a telephone wrote it like a sound.
 */
export function lookInside(
  announced: KeptType,
  beginning: Uint8Array,
): { readonly type: KeptType } | { readonly fault: FileFault } {
  const type = typeOfContent(beginning);
  if (isFilm(announced)) return isLikeFilm(type) ? { type: announced } : { fault: 'wrong_type' };
  if (type === 'film') return { fault: 'film' };
  if (type === undefined || fileKindOf(type) !== fileKindOf(announced))
    return { fault: 'wrong_type' };
  return { type };
}

const isLikeFilm = (type: Found) => type === 'film' || type === 'audio/mp4';
