/** A file that begins as a photograph does. Nothing can draw it, and nobody is in it. */
export const madeUpPhoto = (rest = 'a made-up photograph'): Buffer<ArrayBuffer> =>
  Buffer.concat([Buffer.from('FFD8FFE000104A46494600', 'hex'), Buffer.from(rest)]);
