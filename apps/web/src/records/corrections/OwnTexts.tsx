import type { OwnTextCorrections } from '@rodnapamet/contracts';
import css from '../../accounts/Devices.module.css';
import { withDay } from '../../accounts/day.ts';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/locales.ts';
import { Rest, usePages } from '../../team/Pages.tsx';
import { TextChanges } from '../../texts/TextChanges.tsx';
import { behindFor } from '../../texts/which-page.ts';
import { nameOf } from '../../texts/words.ts';
import { OWN_TEXTS } from './words.ts';

/** Every correction of a text that this member has sent, with what became of it. */
export function OwnTexts({
  path,
  page,
  again,
  language,
  onStale,
}: {
  /** Of the API. */
  readonly path: string;
  /** Where one corrects a text. */
  readonly page: string;
  readonly again: string;
  readonly language: Locale;
  readonly onStale: () => void;
}) {
  const texts = OWN_TEXTS[language];
  const pages = usePages<OwnTextCorrections>(`${path}?`, onStale);
  const all = pages.parts.flatMap(({ corrections }) => corrections);
  return (
    <>
      {all.length === 0 && pages.state === 'resting' && <p>{texts.none}</p>}
      <ul className={css['devices']}>
        {all.map(({ id, about, sentAt, state, decidedAt, isWhole, reason }) => (
          <li key={id}>
            <div>
              <b>{withDay(texts.states[state], decidedAt ?? sentAt, language)}</b>
              <span>{withDay(texts.sent, sentAt, language)}</span>
              {about ? (
                <>
                  <a href={`${page}${behindFor({ id: about.item.id, number: about.number })}`}>
                    {nameOf(texts, about.item.title, about)}
                  </a>
                  <TextChanges changes={about.changes} />
                </>
              ) : (
                <span>{texts.hidden}</span>
              )}
              {isWhole && <span>{texts.whole}</span>}
              {reason !== null && <p>{filled(texts.reason, { reason })}</p>}
            </div>
          </li>
        ))}
      </ul>
      <Rest of={pages} texts={texts} again={again} />
    </>
  );
}
