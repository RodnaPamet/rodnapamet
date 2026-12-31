import { connect } from 'node:net';
import { text } from 'node:stream/consumers';
import { pipeline } from 'node:stream/promises';
import type { Scanner } from './scanner.ts';

/** ClamAV gives up on a file after two minutes, so somebody who is silent for longer has died. */
const LONGEST_SILENCE = 5 * 60_000;

/**
 * ClamAV, which listens somewhere as `clamd`. A file reaches it over the connection, so it needs no way to
 * our storage. https://docs.clamav.net/manual/Usage/Scanning.html#clamd
 */
export function clamdScanner({ hostname, port }: URL, silence = LONGEST_SILENCE): Scanner {
  return {
    isHarmful: async (content, signal) => {
      const socket = connect({ host: hostname, port: Number(port), signal });
      socket.setTimeout(silence, () => {
        socket.destroy(new Error('The scanner has not answered.'));
      });
      const [answer] = await Promise.all([
        text(socket),
        // It takes the end of the connection for a change of mind, so this one stays open.
        pipeline(asked(content), socket, { end: false }),
      ]);
      const verdict = answer.replace(/\0$/u, '');
      // Only the two answers that it gives to a file that it has looked at count. The second one contains
      // a name that others have chosen, and which may well contain "OK".
      if (verdict === 'stream: OK') return false;
      if (/^stream: .+ FOUND$/u.test(verdict)) return true;
      throw new Error(`The scanner could not look at a file: ${verdict || 'it said nothing'}`);
    },
  };
}

/** The question: a command, then pieces which each begin with their length, and one without any at the end. */
async function* asked(content: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
  yield Buffer.from('zINSTREAM\0');
  for await (const piece of content) {
    // An empty piece would be the end, and nobody would look at what comes after it.
    if (piece.length === 0) continue;
    yield lengthOf(piece);
    yield piece;
  }
  yield lengthOf(Buffer.alloc(0));
}

function lengthOf({ length }: Uint8Array): Uint8Array {
  const written = Buffer.alloc(4);
  written.writeUInt32BE(length);
  return written;
}
