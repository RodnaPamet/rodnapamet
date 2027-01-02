import type { Recognitions } from '@rodnapamet/contracts';
import { Notice } from '@rodnapamet/ui';
import { useRef, useState } from 'react';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/locales.ts';
import { Open } from '../../team/Open.tsx';
import { Rest, usePages } from '../../team/Pages.tsx';
import { Told } from './Told.tsx';
import { DECIDING } from './words.ts';

/** One answer is the opposite of the other, so no finger may hit both. */
const apart = { display: 'grid', gap: 16, justifyItems: 'center' } as const;

/** Whom others recognise in the pictures of this member, who says whether that is right. */
export function ToAnswer({
  paths,
  again,
  language,
  onStale,
}: {
  /** The list, where to answer, the first picture of an item, and the pages of items. */
  readonly paths: Readonly<Record<'recognised' | 'answer' | 'views' | 'items', string>>;
  readonly again: string;
  readonly language: Locale;
  readonly onStale: () => void;
}) {
  const texts = DECIDING[language];
  const pages = usePages<Recognitions>(`${paths.recognised}?`, onStale);
  const [answered, setAnswered] = useState<readonly string[]>([]);
  const [said, setSaid] = useState<string>();
  const place = useRef<HTMLDivElement>(null);
  const all = pages.parts
    .flatMap(({ recognitions }) => recognitions)
    .filter(({ id }) => !answered.includes(id));

  return (
    <div ref={place} tabIndex={-1}>
      <p>{texts.toAnswer}</p>
      {all.length === 0 && pages.state === 'resting' && <p>{texts.noneToAnswer}</p>}
      {all.map((one) => {
        const answerWith = (isRight: boolean) => ({
          ...{ path: paths.answer, id: one.id, content: { isRight }, texts, onStale },
          name: filled(isRight ? texts.rightOne : texts.notRightOne, { name: one.name }),
          onOpened: () => {
            // Its buttons go away, and the focus would go with them.
            place.current?.focus();
            setAnswered((ids) => [...ids, one.id]);
            setSaid(isRight ? texts.goesOn : texts.isGone);
          },
        });
        return (
          <section key={one.id} aria-label={one.name}>
            <Told one={one} views={paths.views} items={paths.items} language={language} />
            <div style={apart}>
              <Open {...answerWith(true)}>{texts.right}</Open>
              <Open {...answerWith(false)}>{texts.notRight}</Open>
            </div>
          </section>
        );
      })}
      <Notice>{said}</Notice>
      <Rest of={pages} texts={texts} again={again} />
    </div>
  );
}
