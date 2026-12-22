import { getImageProps } from 'next/image';
import { MEDIA } from '../media.ts';

/** Two drawings of the old letters, one for wide and one for tall screens. Stands behind a page. */
export function Letters({
  first = false,
}: {
  /** People see it when the page opens, without moving down. */
  readonly first?: boolean;
}) {
  const common = {
    alt: '',
    sizes: '100vw',
    quality: 55,
    loading: first ? 'eager' : 'lazy',
    fetchPriority: first ? 'high' : 'auto',
  } as const;
  const wide = getImageProps({ ...MEDIA.letters.wide, ...common }).props;
  const tall = getImageProps({ ...MEDIA.letters.tall, ...common }).props;
  return (
    <picture>
      <source media="(orientation: portrait)" srcSet={tall.srcSet} sizes="100vw" />
      <img {...wide} alt="" />
    </picture>
  );
}
