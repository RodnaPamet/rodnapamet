import { getImageProps } from 'next/image';
import { MEDIA } from '../media.ts';

/** Two drawings of the old letters, one for wide and one for tall screens. Stands behind a page. */
export function Letters() {
  const wide = getImageProps({ ...MEDIA.letters.wide, alt: '', sizes: '100vw' }).props;
  const tall = getImageProps({ ...MEDIA.letters.tall, alt: '', sizes: '100vw' }).props;
  return (
    <picture>
      <source media="(orientation: portrait)" srcSet={tall.srcSet} sizes="100vw" />
      <img {...wide} alt="" />
    </picture>
  );
}
