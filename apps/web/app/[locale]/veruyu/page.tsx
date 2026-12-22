import { Lead, Parchment, PhotoSection, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import Image from 'next/image';
import { MEDIA } from '../../../src/media.ts';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/veruyu';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('creed');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

const photo = (src: string, first = false) => (
  <Image
    src={src}
    alt=""
    fill
    sizes="100vw"
    quality={55}
    loading={first ? 'eager' : 'lazy'}
    fetchPriority={first ? 'high' : 'auto'}
  />
);

/** What the people behind the site believe in. */
export default function Page() {
  const t = useTranslations('creed');
  return (
    <Shell here={HERE}>
      <PhotoSection size="screen" backdrop={photo(MEDIA.village, true)} />
      <Stripe tone="green" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('memory')}</Lead>
        <p>{t('love')}</p>
        <p>{t('trial')}</p>
        <p>{t('faith')}</p>
        <Lead strong>{t('challenge')}</Lead>
        <Lead strong>{t('tell')}</Lead>
        <p>{t('fates')}</p>
        <p>{t('help')}</p>
        <p>{t('pride')}</p>
      </Parchment>
      <Stripe tone="red" />
      <PhotoSection backdrop={photo(MEDIA.tree)} />
      <Stripe tone="green" />
    </Shell>
  );
}
