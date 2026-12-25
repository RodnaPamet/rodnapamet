import type { OwnStewardships } from '@rodnapamet/contracts';
import css from '../accounts/Devices.module.css';
import { withDay } from '../accounts/day.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/routing.ts';
import { PlaceName, type PlacePages } from './Yours.tsx';

type Application = OwnStewardships['applications'][number];

export interface AskedTexts {
  readonly title: string;
  readonly states: Readonly<Record<Application['state'], string>>;
  readonly sent: string;
  readonly reason: string;
}

/** What somebody has asked for, and what our team has answered. */
export function Asked({
  applications,
  pages,
  texts,
  language,
}: {
  readonly applications: readonly Application[];
  readonly pages: PlacePages;
  readonly texts: AskedTexts;
  readonly language: Locale;
}) {
  if (applications.length === 0) return null;
  return (
    <section>
      <h2>{texts.title}</h2>
      <ul className={css['devices']}>
        {applications.map(({ id, place, sentAt, state, decidedAt, reason }) => (
          <li key={id}>
            <div>
              <PlaceName of={place} pages={pages} />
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
