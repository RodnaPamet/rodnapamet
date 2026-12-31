import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { HEAD_SIZE, lookInside, typeOfContent } from './content.ts';

/** Bytes from letters, one for each, with nothing after them but zeros. */
const file = (letters: string, length = 600): Uint8Array =>
  Uint8Array.from({ length }, (_, at) => letters.charCodeAt(at) || 0);

/** A file in boxes that names these programs. The second four letters are a number, not a name. */
const boxes = (first: string, ...others: string[]) =>
  file(
    `\0\0${String.fromCharCode((16 + others.length * 4) >> 8, (16 + others.length * 4) & 255)}ftyp${first}qt  ${others.join('')}avc1`,
  );

describe('typeOfContent', () => {
  it.each([
    ['a JPEG', file('\xFF\xD8\xFF\xE0\0\x10JFIF'), 'image/jpeg'],
    ['a PNG', file('\x89PNG\r\n\x1A\n\0\0\0\rIHDR'), 'image/png'],
    ['a TIFF from a small computer', file('II*\0\x08'), 'image/tiff'],
    ['a TIFF from a large computer', file('MM\0*\0'), 'image/tiff'],
    ['a TIFF of more than 4 GB', file('II+\0\x08'), 'image/tiff'],
    ['the same from a large computer', file('MM\0+\0'), 'image/tiff'],
    ['a WebP', file('RIFF\x10\x20\0\0WEBPVP8 '), 'image/webp'],
    ['a picture of an iPhone', boxes('heic', 'mif1', 'heic'), 'image/heic'],
    ['several pictures of an iPhone', boxes('hevc', 'msf1'), 'image/heic'],
    ['one that names itself later', boxes('mif1', 'MiHB', 'heic'), 'image/heic'],
    ['another HEIF', boxes('mif1', 'jpeg'), 'image/heif'],
    ['several in a HEIF', boxes('msf1'), 'image/heif'],
    ['a PDF', file('%PDF-1.7\n'), 'application/pdf'],
    ['a PDF after other letters', file('\r\nX-Header: 1\r\n%PDF-1.4'), 'application/pdf'],
    ['a sound with a title', file('ID3\x03\0\0'), 'audio/mpeg'],
    ['the same without', file('\xFF\xFB\x90\x64'), 'audio/mpeg'],
    ['one with few samples', file('\xFF\xF3\x40\xC4'), 'audio/mpeg'],
    ['one with even fewer', file('\xFF\xE3\x18\xC4'), 'audio/mpeg'],
    ['one of an older kind', file('\xFF\xFD\x90\x04'), 'audio/mpeg'],
    ['the sound of a voice recorder', boxes('M4A ', 'mp42', 'isom'), 'audio/mp4'],
    ['a book that is read aloud', boxes('M4B '), 'audio/mp4'],
    ['a sound that says so later', boxes('mp42', 'M4A '), 'audio/mp4'],
    ['a sound for programs that also show films', boxes('M4A ', 'avc1'), 'audio/mp4'],
    ['the recording of a telephone', boxes('mp42', 'isom'), 'audio/mp4'],
    ['that of an old telephone', boxes('3gp4', 'isom'), 'audio/mp4'],
    ['a sound in AAC', file('\xFF\xF1\x50\x80'), 'audio/aac'],
    ['one of the older version', file('\xFF\xF9\x50\x80'), 'audio/aac'],
    ['one with a beginning', file('ADIF\0'), 'audio/aac'],
    ['a WAV', file('RIFF\x10\x20\0\0WAVEfmt '), 'audio/wav'],
    ['a long WAV', file('RF64\xFF\xFF\xFF\xFFWAVEds64'), 'audio/wav'],
    ['an Ogg', file('OggS\0\x02\0\0\x01OpusHead'), 'audio/ogg'],
    ['a FLAC', file('fLaC\0\0\0\x22'), 'audio/flac'],
    ['an AMR', file('#!AMR\n\x3C'), 'audio/amr'],
    ['one with a better sound', file('#!AMR-WB\n'), 'audio/amr'],
    [
      'the recording of a browser',
      file('\x1A\x45\xDF\xA3\x42\x82\x84webm\x86\x86A_OPUS'),
      'audio/webm',
    ],
  ])('knows %s', (_, content, type) => {
    expect(typeOfContent(content)).toBe(type);
  });

  it.each([
    ['from an iPhone', boxes('qt  ')],
    ['from a shop', boxes('M4V ', 'isom')],
    ['from a telephone', boxes('isom', 'iso2', 'avc1')],
    ['with a long list of programs', boxes('mp42', ...Array<string>(70).fill('isom'), 'avc1')],
    ['without a name', file('\0\0\0\x08wide\0\0\0\0mdat')],
    ['that begins with its pictures', file('\0\x10\0\0mdat')],
    ['that begins with its contents', file('\0\0\x10\0moov')],
    ['in an AVI', file('RIFF\x10\x20\0\0AVI LIST')],
    ['in a Matroska', file('\x1A\x45\xDF\xA3\x42\x82\x88matroska')],
    ['in a WebM', file('\x1A\x45\xDF\xA3\x42\x82\x84webm\x86\x85V_VP9')],
    ['in an Ogg', file('OggS\0\x02\0\0\x01\x80theora')],
    ['in a Flash', file('FLV\x01\x05')],
    ['from a DVD', file('\0\0\x01\xBA\x44')],
    ['in an old MPEG', file('\0\0\x01\xB3\x14')],
    ['from a camera', file(`G${'\0'.repeat(187)}G${'\0'.repeat(187)}G`)],
  ])('knows a film %s', (_, content) => {
    expect(typeOfContent(content)).toBe('film');
  });

  it.each([
    ['nothing', file('', 0)],
    ['one byte', file('\xFF', 1)],
    ['zeros', file('')],
    ['a text', file('Скъпа бабо')],
    ['a text of Windows', file('\xFF\xFES\0k\0')],
    ['a page', file('<!doctype html><script>')],
    ['a picture with a script in it', file('<svg xmlns="http://www.w3.org/2000/svg">')],
    ['a program', file('MZ\x90\0')],
    ['a ZIP', file('PK\x03\x04')],
    ['a GIF', file('GIF89a')],
    ['an AVIF', boxes('avif', 'mif1')],
    ['several AVIFs', boxes('avis')],
    ['something else in pieces', file('RIFF\x10\x20\0\0RMIDMThd')],
    ['something else in EBML', file('\x1A\x45\xDF\xA3\x42\x82\x84other')],
    ['a PDF that begins too late', file(`${' '.repeat(1020)}%PDF-1.4`, 2000)],
    ['one G in the right place', file(`G${'\0'.repeat(187)}G`)],
    ['a frame with a wrong version', file('\xFF\xEB\x90')],
    ['a frame with a wrong layer', file('\xFF\xFF\x90')],
    ['a frame with a wrong rate', file('\xFF\xFB\xF0')],
    ['a frame with wrong samples', file('\xFF\xFB\x9C')],
    ['a frame with ten bits', file('\xFF\xDB\x90')],
    ['a frame that does not begin', file('\0\xFB\x90')],
    ['a frame that begins later', file('\0\xFF\xFB\x90')],
  ])('does not know %s', (_, content) => {
    expect(typeOfContent(content)).toBeUndefined();
  });

  it('looks at the beginning alone, and never fails', async () => {
    await fc.assert(
      fc.property(fc.uint8Array({ maxLength: 700 }), (content) => {
        const long = new Uint8Array(HEAD_SIZE + 50);
        long.set(content);
        const found = typeOfContent(long);
        expect(typeOfContent(long.fill(1, HEAD_SIZE))).toBe(found);
      }),
    );
    expect(typeOfContent(file('II*\0', 1_000_000))).toBe('image/tiff');
  });
});

describe('lookInside', () => {
  const photo = file('\xFF\xD8\xFF\xE0');

  it('takes a file for what it is', () => {
    expect(lookInside('image/jpeg', photo)).toEqual({ type: 'image/jpeg' });
    expect(lookInside('image/png', photo)).toEqual({ type: 'image/jpeg' });
    expect(lookInside('audio/amr', boxes('3gp4'))).toEqual({ type: 'audio/mp4' });
  });

  it.each([
    ['a PDF', 'image/jpeg', file('%PDF-1.7')],
    ['a photograph', 'application/pdf', photo],
    ['a photograph', 'audio/mpeg', photo],
    ['a text', 'image/jpeg', file('Скъпа бабо')],
  ] as const)('refuses %s that was announced as %s', (_, announced, content) => {
    expect(lookInside(announced, content)).toEqual({ fault: 'wrong_type' });
  });

  it('says of a film that it is one', () => {
    expect(lookInside('audio/mp4', boxes('qt  '))).toEqual({ fault: 'film' });
    expect(lookInside('image/jpeg', boxes('qt  '))).toEqual({ fault: 'film' });
  });
});
