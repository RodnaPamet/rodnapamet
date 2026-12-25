import { searchPlaces } from '@rodnapamet/contracts';
import { Alert, Lead, Names, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { FindPlace } from '../../../src/places/FindPlace.tsx';
import { pickerWords } from '../../../src/places/picker-words.ts';
import { SOURCES } from '../../../src/places/sources.tsx';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { useLandLinks, useRegionLinks } from '../../../src/shell/region-links.ts';
import { Shell } from '../../../src/shell/Shell.tsx';
import { allSettled } from '../../../src/shell/site-map.ts';

const HERE = '/mesta';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('places');
  return {
    title: t('title'),
    description: t('invitation'),
    alternates: addressesFor(HERE, await getLocale()),
  };
}

export default function Page() {
  const t = useTranslations('places');
  const map = useTranslations('map');
  const locale = useLocale();
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('invitation')}</Lead>
        <noscript>
          <Alert>{t('noScript')}</Alert>
        </noscript>
        <FindPlace
          from={searchPlaces.path}
          locale={locale}
          words={pickerWords(locale)}
          folders={{
            town: addressOf(allSettled('town'), locale),
            village: addressOf(allSettled('village'), locale),
          }}
        />
        <p>
          {t.rich('missing', {
            tell: (words) => <a href={addressOf('/lipsva-myasto', locale)}>{words}</a>,
          })}
        </p>
        <p>
          <small>{t.rich('sources', SOURCES)}</small>
        </p>
      </Parchment>
      <Stripe tone="red">{map('list')}</Stripe>
      <Parchment>
        <Names names={useRegionLinks().map(({ slug, ...region }) => ({ id: slug, ...region }))} />
      </Parchment>
      <Stripe tone="red">{map('beyond')}</Stripe>
      <Parchment>
        <Names names={useLandLinks()} />
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
