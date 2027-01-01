'use client';

import type {
  CorrectionDecision,
  WaitingTextCorrections as WaitingOnes,
} from '@rodnapamet/contracts';
import { Fold, type PlayerWords } from '@rodnapamet/ui';
import { useState } from 'react';
import list from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { Decide, type DecideTexts } from '../team/Decide.tsx';
import { Rest, usePages } from '../team/Pages.tsx';
import { PageSoundLater } from './later.tsx';
import { TextChanges } from './TextChanges.tsx';
import { behindFor } from './which-page.ts';
import { nameOf } from './words.ts';

export interface WaitingTextsTexts extends Readonly<
  Record<
    | 'title'
    | 'none'
    | 'loading'
    | 'notLoaded'
    | 'more'
    | 'sent'
    | 'picture'
    | 'sound'
    | 'whole'
    | 'yours'
    | 'member'
    | 'outdated',
    string
  >
> {
  /** What a page of a book is called, and a part of a recording. */
  readonly names: Parameters<typeof nameOf>[0];
  readonly player: PlayerWords;
  readonly accept: DecideTexts['accept'] & { readonly done: string };
  readonly decline: DecideTexts['decline'] & { readonly done: string };
}

interface About {
  /** Of the API. "decide" names the correction, "picture" the page and the size, "sound" the part. */
  readonly paths: Readonly<Record<'decide' | 'picture' | 'sound', string>>;
  /** The page on which a text is corrected, and that of our team. */
  readonly pages: Readonly<Record<'text' | 'team', string>>;
  readonly texts: WaitingTextsTexts;
  readonly language: Locale;
  readonly onStale: () => void;
}

/** The corrections of texts that wait for an answer. */
export function WaitingTexts({
  path,
  again,
  ...about
}: About & { readonly path: string; readonly again: string }) {
  const { texts, onStale } = about;
  const pages = usePages<WaitingOnes>(`${path}?`, onStale);
  const all = pages.parts.flatMap(({ corrections }) => corrections);
  return (
    <section>
      <h2>{texts.title}</h2>
      {all.length === 0 && pages.state === 'resting' && <p>{texts.none}</p>}
      {all.length > 0 && (
        <ul className={list['devices']}>
          {all.map((correction) => (
            <li key={correction.id}>
              <One correction={correction} {...about} />
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </section>
  );
}

function One({
  correction: { id, item, number, sentAt, changes, isWhole, fits, isYours, member, sound },
  paths,
  pages,
  texts,
  language,
  onStale,
}: About & { readonly correction: WaitingOnes['corrections'][number] }) {
  const [answer, setAnswer] = useState<CorrectionDecision['decision']>();
  const name = nameOf(texts.names, item.title, { number, sound });
  // The answer stands where the correction stood, so that the others keep their places.
  if (answer !== undefined) return <Done>{filled(texts[answer].done, { name })}</Done>;
  const page = { id: item.id, number };
  return (
    <div>
      <b>
        <a href={`${pages.text}${behindFor(page)}`}>{name}</a>
      </b>
      <span>{withDay(texts.sent, sentAt, language)}</span>
      <TextChanges changes={changes} />
      {isWhole && <p>{texts.whole}</p>}
      {sound ? (
        <Fold title={texts.sound}>
          <PageSoundLater
            item={item.id}
            sound={sound}
            path={paths.sound}
            name={name}
            words={texts.player}
          />
        </Fold>
      ) : (
        <Fold title={texts.picture}>
          {/* eslint-disable-next-line @next/next/no-img-element -- Our copies have the right size already. */}
          <img
            src={filled(paths.picture, { ...page, name: 'medium' })}
            // Whoever opens it is the first for whom it is loaded.
            loading="lazy"
            alt={name}
          />
        </Fold>
      )}
      {isYours && <p>{texts.yours}</p>}
      {member !== null && !isYours && (
        <p>
          <a href={`${pages.team}#${member}`}>{texts.member}</a>
        </p>
      )}
      <Decide
        path={filled(paths.decide, { id })}
        name={name}
        texts={texts}
        insteadOfYes={fits ? undefined : texts.outdated}
        onDone={setAnswer}
        onStale={onStale}
      />
    </div>
  );
}
