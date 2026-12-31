'use client';

import { useState, type ReactNode } from 'react';
import { Frames } from './Frames.tsx';
import { Reader, type ReaderWords } from './Reader.tsx';

export interface ViewerPicture {
  readonly title: string;
  /** As it stands on the page. */
  readonly small: ReactNode;
  /** As large as we have it. Loaded only when somebody looks. */
  readonly large: ReactNode;
  /** Its width by its height. */
  readonly ratio: number;
}

/** A few pictures in the golden frame that open to the full screen, one after another. */
export function Viewer({
  pictures,
  labels: { open, ...words },
}: {
  readonly pictures: readonly ViewerPicture[];
  readonly labels: ReaderWords & { readonly open: string };
}) {
  const [at, setAt] = useState<number>();
  const pageAt = (page: number) => {
    const { title = open, ratio = 1 } = pictures[page - 1] ?? {};
    return { name: title, ratio };
  };
  return (
    <>
      <Frames
        frames={pictures.map(({ title, small }) => ({
          label: `${open}: ${title}`,
          picture: small,
        }))}
        onOpen={setAt}
      />
      <Reader
        title={at === undefined ? open : pageAt(at).name}
        count={pictures.length}
        at={at}
        onTurn={setAt}
        pageAt={pageAt}
        picture={(page) => pictures[page - 1]?.large}
        words={words}
      />
    </>
  );
}
