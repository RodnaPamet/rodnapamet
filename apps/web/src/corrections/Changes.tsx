import type { OwnCorrections } from '@rodnapamet/contracts';
import { writePoint, type PlaceChanges } from '@rodnapamet/domain';
import type { ReactNode } from 'react';
import css from './Changes.module.css';
import { nameInWords, type NameWords } from './words.ts';

/** What a correction changes, each part as it was and as it would be. */
export type SomeChanges = OwnCorrections['corrections'][number]['changes'] | PlaceChanges;

export interface ChangesTexts {
  readonly ours: string;
  readonly names: string;
  readonly history: string;
  readonly point: string;
}

/** What goes crossed out, what comes in its place below it. */
function Instead({ before, after }: { readonly before: ReactNode; readonly after: ReactNode }) {
  return (
    <>
      {before && (
        <p>
          <del>{before}</del>
        </p>
      )}
      {after && (
        <p>
          <ins>{after}</ins>
        </p>
      )}
    </>
  );
}

/** What somebody wants to change on the page of a place. */
export function Changes({
  changes: { ours, names, history, point },
  texts,
  words,
}: {
  readonly changes: SomeChanges;
  readonly texts: ChangesTexts;
  readonly words: NameWords;
}) {
  const facts = [
    ours && { name: texts.ours, value: <Instead {...ours} /> },
    names && {
      name: texts.names,
      value: names.map(({ before, after }, index) => (
        <Instead
          key={index}
          before={before && nameInWords(before, words)}
          after={after && nameInWords(after, words)}
        />
      )),
    },
    history && {
      name: texts.history,
      value: (
        <Instead
          before={history.before && `${history.before.text} (${history.before.source})`}
          after={history.after && `${history.after.text} (${history.after.source})`}
        />
      ),
    },
    point && {
      name: texts.point,
      value: (
        <Instead
          before={point.before && writePoint(point.before)}
          after={point.after && writePoint(point.after)}
        />
      ),
    },
  ];
  return (
    <dl className={css['changes']}>
      {facts.map(
        (fact) =>
          fact && (
            <div key={fact.name}>
              <dt>{fact.name}</dt>
              <dd>{fact.value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
