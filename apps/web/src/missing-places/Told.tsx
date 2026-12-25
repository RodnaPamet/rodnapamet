import type { OwnMissingPlaces } from '@rodnapamet/contracts';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { PlaceName, type PlacePages } from '../stewards/Yours.tsx';

type Place = OwnMissingPlaces['places'][number];

export interface ToldTexts {
  readonly title: string;
  readonly states: Readonly<Record<Place['state'], string>>;
  readonly sent: string;
  readonly near: string;
  readonly reason: string;
}

/** The places that somebody has told us of, and what our team has answered. */
export function Told({
  places,
  pages,
  texts,
  language,
}: {
  readonly places: readonly Place[];
  readonly pages: PlacePages;
  readonly texts: ToldTexts;
  readonly language: Locale;
}) {
  if (places.length === 0) return null;
  return (
    <section>
      <h2>{texts.title}</h2>
      <ul className={css['devices']}>
        {places.map(({ id, name, near, sentAt, state, decidedAt, reason, became }) => (
          <li key={id}>
            <div>
              {became ? <PlaceName of={became} pages={pages} /> : <b>{name}</b>}
              <span>{filled(texts.near, { name: near.name })}</span>
              <span>{withDay(texts.states[state], decidedAt ?? sentAt, language)}</span>
              <span>{withDay(texts.sent, sentAt, language)}</span>
              {reason !== null && <p>{filled(texts.reason, { reason })}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
