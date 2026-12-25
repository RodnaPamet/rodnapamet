'use client';

import type { CorrectionDecision, WaitingCorrections } from '@rodnapamet/contracts';
import { Fold } from '@rodnapamet/ui';
import { useState } from 'react';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { Rest, usePages } from '../team/Pages.tsx';
import { reasonIn, ReasonField } from '../team/ReasonField.tsx';
import { TeamForm, type TeamFormTexts } from '../team/TeamForm.tsx';
import { Changes, type ChangesTexts } from './Changes.tsx';
import type { NameWords } from './words.ts';

export interface WaitingTexts {
  readonly title: string;
  readonly none: string;
  readonly loading: string;
  readonly notLoaded: string;
  readonly more: string;
  readonly sent: string;
  readonly source: string;
  readonly yours: string;
  readonly member: string;
  readonly outdated: string;
  readonly accept: TeamFormTexts & { readonly done: string };
  readonly decline: TeamFormTexts &
    Readonly<Record<'open' | 'reason' | 'reasonHint' | 'wrongReason' | 'done', string>>;
}

interface About {
  /** Of the API. It names the correction. */
  readonly decide: string;
  /** The page of our team, which finds a member by the number behind the "#". */
  readonly team: string;
  readonly texts: WaitingTexts;
  readonly changes: ChangesTexts;
  readonly words: NameWords;
  readonly language: Locale;
  readonly onAccepted?: () => void;
  readonly onStale: () => void;
}

const NOTHING: readonly string[] = [];
const REASON = ['reason'];

type OneWaiting = WaitingCorrections['corrections'][number];

/** The corrections that wait for an answer, of one place or of all for which somebody may decide. */
export function Waiting({
  path,
  again,
  ofOnePlace,
  ...about
}: About & {
  readonly path: string;
  readonly again: string;
  /** Then the page has named it already. */
  readonly ofOnePlace: boolean;
}) {
  const { texts, onStale } = about;
  const pages = usePages<WaitingCorrections>(path, onStale);
  const all = pages.parts.flatMap(({ corrections }) => corrections);
  return (
    <section>
      <h2>{texts.title}</h2>
      {all.length === 0 && pages.state === 'resting' && <p>{texts.none}</p>}
      {all.length > 0 && (
        <ul className={css['devices']}>
          {all.map((correction) => (
            <li key={correction.id}>
              <One correction={correction} ofOnePlace={ofOnePlace} {...about} />
            </li>
          ))}
        </ul>
      )}
      <Rest of={pages} texts={texts} again={again} />
    </section>
  );
}

function One({
  correction: { id, place, sentAt, changes, source, fits, isYours, member },
  ofOnePlace,
  decide,
  team,
  texts,
  changes: changesTexts,
  words,
  language,
  onAccepted,
  onStale,
}: About & { readonly correction: OneWaiting; readonly ofOnePlace: boolean }) {
  const [answer, setAnswer] = useState<CorrectionDecision['decision']>();
  const sent = withDay(texts.sent, sentAt, language);
  const path = filled(decide, { id });
  // The answer stands where the correction stood, so that the others keep their places.
  if (answer !== undefined) return <Done>{filled(texts[answer].done, { name: place.name })}</Done>;
  return (
    <div>
      {ofOnePlace ? (
        <b>{sent}</b>
      ) : (
        <>
          <b>
            <a href={`#${place.id}`}>{place.name}</a>
            {place.municipality !== null && ` (${place.municipality})`}
          </b>
          <span>{sent}</span>
        </>
      )}
      <Changes changes={changes} texts={changesTexts} words={words} />
      <span>{filled(texts.source, { source })}</span>
      {isYours && <p>{texts.yours}</p>}
      {member !== null && !isYours && (
        <p>
          <a href={`${team}#${member}`}>{texts.member}</a>
        </p>
      )}
      {fits ? (
        <TeamForm
          path={path}
          fields={NOTHING}
          read={() => ({ decision: 'accept' }) satisfies CorrectionDecision}
          wrongs={{}}
          texts={texts.accept}
          onDone={() => {
            setAnswer('accept');
            onAccepted?.();
          }}
          onStale={onStale}
        >
          {() => null}
        </TeamForm>
      ) : (
        <p>{texts.outdated}</p>
      )}
      <Fold title={texts.decline.open}>
        <TeamForm
          path={path}
          fields={REASON}
          read={(entries) => {
            const reason = reasonIn(entries);
            return reason === undefined
              ? REASON
              : ({ decision: 'decline', reason } satisfies CorrectionDecision);
          }}
          wrongs={{ reason: texts.decline.wrongReason }}
          texts={texts.decline}
          onDone={() => {
            setAnswer('decline');
          }}
          onStale={onStale}
        >
          {(wrong) => <ReasonField texts={texts.decline} wrong={wrong['reason']} />}
        </TeamForm>
      </Fold>
    </div>
  );
}
