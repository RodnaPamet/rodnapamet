'use client';

import type { ComponentProps } from 'react';
import { ItemList, type ItemListTexts } from './ItemList.tsx';

export type ItemsTexts = ItemListTexts & Readonly<Record<'title' | 'toRecords', string>>;

/** What a member has brought or begun to bring, below the form for something new. */
export function Items({
  path,
  pages,
  texts,
  ...rest
}: Omit<ComponentProps<typeof ItemList>, 'pages' | 'texts'> & {
  readonly pages: ComponentProps<typeof ItemList>['pages'] & { readonly records: string };
  readonly texts: ItemsTexts;
}) {
  return (
    <>
      <h2>{texts.title}</h2>
      <p>
        <a href={pages.records}>{texts.toRecords}</a>
      </p>
      <ItemList path={`${path}?`} {...{ pages, texts, ...rest }} />
    </>
  );
}
