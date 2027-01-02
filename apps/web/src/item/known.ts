import type { PublicItem, PublicRecording } from '@rodnapamet/core/archive';
import { mayBeOldStyle, MENTION_ROLES, type MentionRole } from '@rodnapamet/domain';
import { sayDate } from '../contribute/say-date.ts';
import { filled } from '../forms/filled.ts';
import type { Locale } from '../i18n/locales.ts';
import type { Messages } from '../i18n/messages.ts';
import { fromLeftToRight } from './left-to-right.ts';

/** How a page says what is known. They go with the page where that is put together in the browser. */
export type KnownTexts = Pick<
  Messages['item'],
  'facts' | 'calendar' | 'years' | 'forms' | 'speaker'
> &
  Pick<Messages['tell'], 'dates'> &
  Pick<Messages['interview']['form'], 'stories'>;

export const knownTexts = ({ item, tell, interview }: Messages): KnownTexts => {
  const { facts, calendar, years, forms, speaker } = item;
  return {
    ...{ facts, calendar, years, forms, speaker },
    ...{ dates: tell.dates, stories: interview.form.stories },
  };
};

export interface Fact {
  readonly name: string;
  readonly value: string;
}

/* The fields that may be missing may also hold nothing, because that is how they come out of an answer of the API. */

interface Mentioned {
  readonly role: MentionRole;
  readonly name: string;
  readonly position?: object | undefined;
  readonly bornIn?: number | undefined;
  readonly diedIn?: number | undefined;
}

interface Common extends Pick<
  PublicItem,
  'dated' | 'date' | 'institution' | 'source' | 'language'
> {
  readonly mentions: readonly Mentioned[];
}
/** Somebody who speaks in a recording, with what they have agreed to have shown. */
export interface Speaker extends Pick<Mentioned, 'bornIn' | 'diedIn'> {
  readonly name?: string | undefined;
  readonly initials?: string | undefined;
  readonly age?: number | undefined;
  readonly settlement?: string | undefined;
  readonly region?: string | undefined;
}

interface Spoken extends Pick<PublicRecording, 'kind' | 'form' | 'story'> {
  readonly speakers: readonly Speaker[];
}

interface Known {
  readonly item: Common & (Pick<PublicItem, 'kind'> | Spoken);
  /** The villages and towns that it is about, each with where it is. */
  readonly where: readonly string[];
  /** Where somebody who speaks in it is from, if they have told. */
  readonly homeOf: (speaker: Speaker) => string | undefined;
}

/** What is not known is not mentioned either. */
export function knownOf(
  { item, where, homeOf }: Known,
  words: KnownTexts,
  language: Locale,
): readonly Fact[] {
  const { facts } = words;
  const people = MENTION_ROLES.map((role) => {
    const those = item.mentions.filter((mention) => mention.role === role);
    const inOrder = role === 'shown' && item.kind === 'photo' && fromLeftToRight(those);
    const name = item.kind === 'audio' && role === 'made' ? 'recorded' : role;
    return {
      name: facts[inOrder ? 'leftToRight' : name],
      value: (inOrder || those).map((mention) => sayYears(mention, words)).join(', '),
    };
  });
  const heard = item.kind === 'audio' && [
    {
      name: facts[item.speakers.length > 1 ? 'speakers' : 'speaks'],
      value: item.speakers.map((speaker) => saySpeaker(speaker, homeOf(speaker), words)).join('; '),
    },
    { name: facts.form, value: sayForm(item, words) },
  ];
  return [
    ...(heard || []),
    { name: facts.when, value: sayWhen(item, words, language) },
    { name: facts.where, value: where.join('; ') },
    ...people,
    { name: facts.original, value: item.institution },
    { name: facts.source, value: item.source },
    {
      name: facts.language,
      value:
        item.language && new Intl.DisplayNames(language, { type: 'language' }).of(item.language),
    },
  ].flatMap(({ name, value }) => (value ? [{ name, value }] : []));
}

/** "баба Донка (1891–1974)", as far as the years are known. */
function sayYears(
  { name, bornIn, diedIn }: Omit<Mentioned, 'role' | 'position'>,
  { years }: KnownTexts,
): string {
  if (bornIn !== undefined && diedIn !== undefined)
    return filled(years.both, { name, born: bornIn, died: diedIn });
  if (bornIn !== undefined) return filled(years.born, { name, born: bornIn });
  return diedIn === undefined ? name : filled(years.died, { name, died: diedIn });
}

/**
 * "Донка Примерова, на 82 години, от Белица", "Д. П." or "Човек на 82 години от област Габрово", as each of them has
 * agreed to: see docs/adr/0051-who-speaks-in-a-recording.md.
 */
function saySpeaker(
  { name, initials, age, bornIn, diedIn }: Speaker,
  home: string | undefined,
  words: KnownTexts,
): string {
  const { speaker } = words;
  const more = [
    ...(age === undefined ? [] : [filled(speaker.age, { age })]),
    ...(home === undefined ? [] : [filled(speaker.from, { place: home })]),
  ];
  const known = name === undefined ? initials : sayYears({ name, bornIn, diedIn }, words);
  if (known !== undefined) return [known, ...more].join(', ');
  return more.length > 0 ? [speaker.person, ...more].join(' ') : speaker.nobody;
}

/** What kind of interview it is. Nothing if nobody has told. */
function sayForm({ form, story }: Spoken, { stories, forms }: KnownTexts) {
  if (form === 'story' && story !== null && story !== 'other') return stories[story];
  return form && forms[form];
}

function sayWhen(
  { date, dated }: Common,
  { dates, calendar }: KnownTexts,
  language: Locale,
): string | null {
  if (!date) return dated;
  const said = sayDate(date.edtf, dates, language);
  if (!mayBeOldStyle(date.edtf)) return said;
  return filled(calendar[date.calendar ?? 'unknown'], { date: said });
}
