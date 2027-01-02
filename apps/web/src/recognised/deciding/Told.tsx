import type { OpenedRecognition } from '@rodnapamet/contracts';
import { Facts } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { Picture } from '../../contribute/Picture.tsx';
import type { Locale } from '../../i18n/locales.ts';
import { filled } from '../../forms/filled.ts';
import { RECOGNISING } from '../words.ts';
import { DECIDING } from './words.ts';

/** Whom somebody has recognised: where in the picture, and everything that they say. */
export function Told({
  one,
  views,
  items,
  language,
  children,
}: {
  readonly one: Omit<OpenedRecognition, 'isAgreed'>;
  /** The first picture of an item, with "{id}" in the address. */
  readonly views: string;
  /** Below which the pages of items are. */
  readonly items: string;
  readonly language: Locale;
  /** What whoever has brought the picture says about it. */
  readonly children?: ReactNode;
}) {
  const [texts, { from }] = [DECIDING[language], RECOGNISING[language]];
  const { item, x, y } = one;
  const title = item.title ?? texts.untitled;
  return (
    <>
      <Picture src={views.replace('{id}', item.id)} alt={title} marks={[{ x, y }]} />
      <Facts
        facts={[
          { name: texts.name, value: one.name },
          { name: texts.born, value: one.bornIn ?? texts.unknown },
          { name: texts.died, value: one.diedIn ?? texts.unknown },
          { name: texts.knownFrom, value: filled(texts.quoted, { words: from[one.knownFrom] }) },
          { name: texts.item, value: <a href={`${items}/${item.id}`}>{title}</a> },
          ...(children ? [{ name: texts.contributor, value: children }] : []),
        ]}
      />
    </>
  );
}
