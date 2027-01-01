import type { OpenedReview } from '@rodnapamet/contracts';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/locales.ts';
import { Lines } from '../texts/Lines.tsx';
import { DOWN } from './down/words.ts';
import type { ReviewTexts } from './texts.ts';

/** Why nobody can see it now, in the words that its contributor has got. */
export function Hidden({
  since,
  takedown,
  language,
  texts,
}: {
  readonly since: string;
  readonly takedown: OpenedReview['takedown'];
  readonly language: Locale;
  readonly texts: ReviewTexts;
}) {
  const { hidden, takeDown } = DOWN[language];
  const { grounds, causes } = texts;
  return (
    <>
      <h2>{hidden.title}</h2>
      <p>{withDay(texts.waiting.since, since, language)}</p>
      {takedown === null ? (
        <p>{hidden.nobody}</p>
      ) : (
        <>
          <p>{takedown.isYours ? hidden.yours : hidden.others}</p>
          <p>{`${takeDown.ground}: ${grounds[takedown.ground]}`}</p>
          <p>{`${takeDown.cause}: ${causes[takedown.cause]}`}</p>
          <Lines of={takedown.explanation} />
        </>
      )}
    </>
  );
}
