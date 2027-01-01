'use client';

import { copiesOf, type Extent } from '@rodnapamet/domain';
import { TextButton } from '@rodnapamet/ui';
import { useId, useState } from 'react';
import { filled } from '../forms/filled.ts';
import css from './Texts.module.css';
import type { WhichPage } from './which-page.ts';

export type PagePictureTexts = Readonly<Record<'name' | 'closer', string>>;

/** A page as it was printed or written, in a window that moves over it. */
export function PagePicture({
  page,
  path,
  size,
  name,
  texts,
}: {
  readonly page: WhichPage;
  /** Of the API. It names the page and the size of the picture. */
  readonly path: string;
  readonly size: Extent;
  /** Which page of which book it is. */
  readonly name: string;
  readonly texts: PagePictureTexts;
}) {
  const [isClose, setClose] = useState(false);
  const caption = useId();
  const copy = (view: string) => filled(path, { ...page, name: view });
  return (
    <figure className={css['picture']}>
      <figcaption id={caption}>{texts.name}</figcaption>
      {/* Without a stop here, whoever has no mouse could not move it. */}
      <div role="region" aria-labelledby={caption} tabIndex={0}>
        {/* eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already. */}
        <img
          src={copy('medium')}
          srcSet={copiesOf(size)
            .map(({ name: view, width }) => `${copy(view)} ${String(width)}w`)
            .join(', ')}
          sizes={isClose ? '(width < 992px) 200vw, 960px' : '(width < 992px) 100vw, 480px'}
          alt={name}
          width={size.width}
          height={size.height}
          data-close={isClose || undefined}
        />
      </div>
      <TextButton
        aria-pressed={isClose}
        onClick={() => {
          setClose(!isClose);
        }}
      >
        {texts.closer}
      </TextButton>
    </figure>
  );
}
