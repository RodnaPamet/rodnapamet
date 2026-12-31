'use client';

import type { OwnItemPage } from '@rodnapamet/contracts';
import { TextButton } from '@rodnapamet/ui';
import css from '../../accounts/Devices.module.css';
import { withDay } from '../../accounts/day.ts';
import { takeFocus } from '../../forms/focus.ts';
import type { Locale } from '../../i18n/routing.ts';
import { Asking, type Agreement, type AskingTexts } from './Asking.tsx';

export type Given = OwnItemPage['consents'][number];

/** Who is about to agree: the contributor, or somebody at their side. */
export type Asked = 'own' | 'other';

export type AgreedTexts = AskingTexts &
  Readonly<Record<'title' | 'about' | 'own' | 'other' | 'read', string>> & {
    readonly given: Readonly<Record<Given['way'], string>>;
    /** Of those that do not count any more. */
    readonly worth: Readonly<Record<Exclude<Given['worth'], 'stands'>, string>>;
  };

/** Who has agreed to be seen in a photograph, and a way to write down one more. */
export function Agreed({
  consents,
  asked,
  isOpen,
  finished,
  agreement,
  texts,
  language,
  onAsk,
  onGiven,
}: {
  readonly consents: readonly Given[];
  readonly asked: Asked | undefined;
  /** Somebody wants to go on while a consent is neither written down nor given up. */
  readonly isOpen: boolean;
  /** How often somebody has agreed or given up here. Each time the title takes the focus. */
  readonly finished: number;
  readonly agreement: Agreement;
  readonly texts: AgreedTexts;
  readonly language: Locale;
  readonly onAsk: (asked: Asked | undefined) => void;
  /** With the code for the slip of whoever has no account. */
  readonly onGiven: (consent: Given, code: string | null) => void;
}) {
  /** Nobody agrees twice for themselves. */
  const isIn = consents.some(({ way, worth }) => way === 'tap' && worth === 'stands');
  const others = isIn ? (['other'] as const) : (['own', 'other'] as const);

  return (
    <>
      <h3 key={finished} ref={finished > 0 ? takeFocus : undefined} tabIndex={-1}>
        {texts.title}
      </h3>
      <p>{texts.about}</p>
      {consents.length > 0 && (
        <ul className={css['devices']} aria-label={texts.title}>
          {consents.map(({ id, way, givenAt, worth }) => (
            <li key={id}>
              <div>
                <b>{withDay(texts.given[way], givenAt, language)}</b>
                {worth !== 'stands' && <span>{texts.worth[worth]}</span>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {asked === undefined ? (
        others.map((who) => (
          <TextButton
            key={who}
            onClick={() => {
              onAsk(who);
            }}
          >
            {texts[who]}
          </TextButton>
        ))
      ) : (
        <>
          <h4 ref={takeFocus} tabIndex={-1}>
            {texts[asked]}
          </h4>
          {asked === 'other' && <p>{texts.read}</p>}
          <Asking
            {...{ isOwn: asked === 'own', isOpen, agreement, texts, language }}
            onCancel={() => {
              onAsk(undefined);
            }}
            onGiven={(consent, code) => {
              onGiven({ ...consent, worth: 'stands' }, code);
            }}
          />
        </>
      )}
    </>
  );
}
