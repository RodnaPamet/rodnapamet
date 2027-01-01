/** How long it is silent. */
export const SECONDS = 90;
const RATE = 8000;

/** A minute and a half in which nobody says anything, as a WAV file. */
export function silence(): Buffer {
  const samples = SECONDS * RATE;
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE, 28);
  head.writeUInt16LE(1, 32);
  head.writeUInt16LE(8, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples, 40);
  return Buffer.concat([head, Buffer.alloc(samples, 128)]);
}

/** As a storage answers. Without pieces a browser can not go to another place in a sound. */
export function piece(sound: Buffer, range = 'bytes=0-') {
  const [from = 0, to = sound.length - 1] = (range.match(/\d+/gu) ?? []).map(Number);
  return {
    status: 206,
    contentType: 'audio/wav',
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${String(from)}-${String(to)}/${String(sound.length)}`,
    },
    body: sound.subarray(from, to + 1),
  };
}
