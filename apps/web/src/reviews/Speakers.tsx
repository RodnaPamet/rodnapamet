import type { OpenedReview } from '@rodnapamet/contracts';
import { TextButton } from '@rodnapamet/ui';
import css from '../accounts/Devices.module.css';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { sayConsent, sayLife, sayPlace } from './say.ts';
import type { ReviewTexts } from './texts.ts';

type Interview = NonNullable<OpenedReview['interview']>;
type Agreed = NonNullable<Interview['speakers'][number]['consent']>;

/** The form asks the contributor, so its words are not ours: "Това съм аз". */
function sayRelation(
  relation: Interview['speakers'][number]['who']['relation'],
  { heard, relations }: ReviewTexts,
  language: Locale,
): readonly string[] {
  if (relation === undefined) return [];
  if (relation === 'self') return [heard.self];
  const said = relations[relation].toLocaleLowerCase(language);
  return [filled(heard.relation, { relation: said })];
}

/** Who speaks in a recording, what was told about them, and how each of them agrees. */
export function Speakers({
  interview,
  language,
  texts,
  onPlay,
}: {
  readonly interview: Interview;
  readonly language: Locale;
  readonly texts: ReviewTexts;
  readonly onPlay: (place: NonNullable<Agreed['heard']>) => void;
}) {
  const { heard: words } = texts;
  return (
    <>
      <h3>{words.speakers}</h3>
      <ul className={css['devices']}>
        {interview.speakers.map(({ who, consent }) => {
          const name = who.name ?? words.nameless;
          const home = interview.homes.find(({ id }) => id === who.settlement);
          const about = [
            ...sayRelation(who.relation, texts, language),
            ...(who.age === undefined ? [] : [filled(words.age, { age: String(who.age) })]),
            ...(home ? [filled(words.from, { place: sayPlace(home) })] : []),
            ...sayLife(who, texts),
          ];
          return (
            <li key={who.id}>
              <div>
                <b>{name}</b>
                <span>{about.join(', ')}</span>
                <span>{consent ? sayConsent(consent, texts, language) : words.noConsent}</span>
                {consent && <span>{consent.isNamed ? words.named : words.unnamed}</span>}
              </div>
              {consent?.heard && (
                <TextButton
                  onClick={() => {
                    if (consent.heard) onPlay(consent.heard);
                  }}
                >
                  {filled(words.agrees, { name })}
                </TextButton>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
