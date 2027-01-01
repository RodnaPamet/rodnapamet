import type { PublicRecording } from '@rodnapamet/core/archive';
import type { Locale } from '../i18n/locales.ts';
import { nameIn, titleOfWhole, type Texts } from '../places/names.ts';
import { withSmallStart, type Settled } from '../places/whereabouts.ts';
import { isWhole } from '../shell/site-map.ts';
import { sayYears } from './years.ts';

/** Villages and towns by the number under which somebody who speaks has told of theirs. */
export type Homes = ReadonlyMap<string, Settled>;

type Speaker = PublicRecording['speakers'][number];

/**
 * "Донка Примерова, на 82 години, от Белица", "Д. П." or "Човек на 82 години от област Габрово", as each of them has
 * agreed to: see docs/adr/0051-who-speaks-in-a-recording.md.
 */
export function saySpeaker(
  { name, initials, age, settlement, region, ...years }: Speaker,
  homes: Homes | undefined,
  t: Texts,
  locale: Locale,
): string {
  const home = settlement === undefined ? undefined : homes?.get(settlement)?.settlement;
  const whole = region !== undefined && { kind: 'region' as const, slug: region };
  const from =
    (home && nameIn(locale, home)) ??
    (whole && isWhole(whole) ? withSmallStart(titleOfWhole(t, whole)) : undefined);
  const more = [
    ...(age === undefined ? [] : [t('item.speaker.age', { age })]),
    ...(from === undefined ? [] : [t('item.speaker.from', { place: from })]),
  ];
  const known = name === undefined ? initials : sayYears({ name, ...years }, t);
  if (known !== undefined) return [known, ...more].join(', ');
  return more.length > 0 ? [t('item.speaker.person'), ...more].join(' ') : t('item.speaker.nobody');
}

/** What kind of interview it is. Nothing if nobody has told. */
export function sayForm({ form, story }: Pick<PublicRecording, 'form' | 'story'>, t: Texts) {
  if (form === 'story' && story !== null && story !== 'other')
    return t(`interview.form.stories.${story}`);
  return form && t(`item.forms.${form}`);
}
