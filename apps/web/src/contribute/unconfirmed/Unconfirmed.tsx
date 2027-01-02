import type { OwnItemPage } from '@rodnapamet/contracts';
import type { Locale } from '../../i18n/locales.ts';
import { UNCONFIRMED } from './words.ts';

/** Whoever has died only according to the contributor: their names show once one of us says so too. */
export function Unconfirmed({
  item,
  language,
}: {
  readonly item: Pick<OwnItemPage, 'mentions' | 'interview'>;
  readonly language: Locale;
}) {
  const people = [...item.mentions, ...(item.interview?.speakers ?? []).map(({ who }) => who)];
  const waiting = people.filter(({ isDoubtful }) => isDoubtful);
  if (waiting.length === 0) return null;
  const texts = UNCONFIRMED[language];
  return (
    <>
      <p>{texts.title}</p>
      <ul>
        {waiting.map(({ id, name }) => (
          <li key={id}>{name}</li>
        ))}
      </ul>
      <p>{texts.about}</p>
    </>
  );
}
