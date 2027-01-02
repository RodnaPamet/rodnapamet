import sharp from 'sharp';

/**
 * Our program for pictures, for files of strangers. It knows many more kinds than we take, and some of them may name
 * other files. So it opens from the disk only what we take, whatever a file says it is, and from our own hands the
 * blots that `picture.ts` draws.
 */
sharp.block({ operation: ['VipsForeignLoad'] });
sharp.unblock({
  operation: ['JpegFile', 'PngFile', 'WebpFile', 'TiffFile', 'SvgBuffer', 'PngBuffer'].map(
    (kind) => `VipsForeignLoad${kind}`,
  ),
});

export default sharp;
