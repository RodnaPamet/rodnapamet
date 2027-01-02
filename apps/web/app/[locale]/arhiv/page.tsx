import { meetRecording, searchArchive, searchPlaces } from '@rodnapamet/contracts';
import { ITEM_KINDS } from '@rodnapamet/domain';
import { Alert, Lead, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { SearchArchive } from '../../../src/archive/SearchArchive.tsx';
import { searchWords } from '../../../src/archive/words.ts';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { titleOfWhole } from '../../../src/places/names.ts';
import { pickerWords } from '../../../src/places/picker-words.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';
import { LANDS, REGIONS } from '../../../src/shell/site-map.ts';

const HERE = '/arhiv';

/** Older photographs hardly exist. Whoever looks for an older book leaves the years alone. */
const FIRST_DECADE = 1850;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('archive');
  return {
    title: t('title'),
    description: t('about'),
    alternates: addressesFor(HERE, await getLocale()),
  };
}

export default function Page() {
  const t = useTranslations();
  const locale = useLocale();
  const { compare } = new Intl.Collator(locale);
  const areas = [REGIONS, LANDS].flatMap((wholes) =>
    wholes
      .map((whole) => ({ id: whole.slug, name: titleOfWhole(t, whole) }))
      .sort((one, other) => compare(one.name, other.name)),
  );
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('archive.title')}
      </Stripe>
      <SearchArchive
        {...{ locale, areas }}
        words={searchWords(locale)}
        kinds={ITEM_KINDS.map((id) => ({ id, name: t(`item.kinds.${id}`) }))}
        decades={decadesUntil(new Date().getFullYear())}
        picker={{ ...pickerWords(locale), ...MESSAGES[locale].archive.picker }}
        addresses={{
          items: searchArchive.path,
          random: meetRecording.path,
          places: searchPlaces.path,
          item: addressOf(HERE, locale),
          add: addressOf('/prinos', locale),
        }}
      >
        <Lead>{t('archive.about')}</Lead>
        <noscript>
          <Alert>{t('archive.noScript')}</Alert>
        </noscript>
      </SearchArchive>
      <Stripe tone="red" />
    </Shell>
  );
}

function decadesUntil(year: number): readonly number[] {
  const count = Math.floor((year - FIRST_DECADE) / 10) + 1;
  return Array.from({ length: count }, (_, place) => FIRST_DECADE + place * 10);
}
