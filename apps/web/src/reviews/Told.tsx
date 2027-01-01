import type { OpenedReview } from '@rodnapamet/contracts';
import { mayBeOldStyle } from '@rodnapamet/domain';
import { Facts } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { sayDate } from '../contribute/say-date.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import { sayConsent, sayLife, sayPlace } from './say.ts';
import type { ReviewTexts } from './texts.ts';

interface About {
  readonly review: OpenedReview;
  readonly language: Locale;
  readonly texts: ReviewTexts;
}

/** What the contributor has told, all of it, and who has agreed to be seen. */
export function Told({ review, language, texts }: About) {
  const { told } = texts;
  const { description } = review.facts;
  return (
    <>
      <h2>{told.title}</h2>
      <Facts facts={factsOf({ review, language, texts })} />
      {description !== null && (
        <>
          <h3>{told.description}</h3>
          {description.split(/\s*\n\s*/u).map((line, place) => (
            <p key={place}>{line}</p>
          ))}
        </>
      )}
      <h3>{told.people}</h3>
      {review.mentions.length === 0 && <p>{told.nobody}</p>}
      {review.mentions.map(({ id, role, name, ...life }) => (
        <p key={id}>
          <b>{name}</b>: {[told.roles[role], ...sayLife(life, texts)].join(', ')}
        </p>
      ))}
      {/* Those who speak are named with their consents beside the recording. */}
      {review.interview === null && review.facts.showsLiving === true && (
        <>
          <h3>{told.consents}</h3>
          {review.consents.length === 0 && <p>{told.noConsent}</p>}
          {review.consents.map((consent) => (
            <p key={consent.id}>{sayConsent(consent, texts, language)}</p>
          ))}
        </>
      )}
    </>
  );
}

function factsOf({ review, language, texts }: About) {
  const { told } = texts;
  const { facts, places, interview, given } = review;
  const { holder, rights, showsLiving } = facts;
  const facts_: readonly [string, ReactNode][] = [
    [told.kind, texts.kinds[facts.kind]],
    [told.form, interview?.form && texts.forms[interview.form]],
    [told.story, interview?.story && texts.stories[interview.story]],
    [told.when, whenIs(facts.date, texts, language)],
    [told.inWords, facts.dated],
    [told.where, places.map(sayPlace).join('; ')],
    [told.rights, rights && told.choices[rights]],
    [told.rightsNote, facts.rightsNote],
    [told.holder, holder && told.holders[holder]],
    [told.institution, facts.institution],
    [told.source, facts.source],
    [
      told.language,
      facts.language && new Intl.DisplayNames(language, { type: 'language' }).of(facts.language),
    ],
    [told.living, showsLiving !== null && (showsLiving ? told.yes : told.no)],
    [told.forWhom, given && told.given[given.isAgreed ? 'yes' : 'no']],
  ];
  return facts_.flatMap(([name, value]) => (value ? [{ name, value }] : []));
}

function whenIs(
  date: OpenedReview['facts']['date'],
  { dates, calendar }: ReviewTexts,
  language: Locale,
): string | null {
  if (date === null) return null;
  const said = sayDate(date.edtf, dates, language);
  return mayBeOldStyle(date.edtf)
    ? filled(calendar[date.calendar ?? 'unknown'], { date: said })
    : said;
}
