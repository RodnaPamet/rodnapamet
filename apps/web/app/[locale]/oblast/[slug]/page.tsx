import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isRegion, REGION_SLUGS, type RegionSlug } from '../../../../src/regions.ts';
import { addressesFor, addressOf, type Place } from '../../../../src/shell/places.ts';
import { Shell } from '../../../../src/shell/Shell.tsx';

export const generateStaticParams = () => REGION_SLUGS.map((slug) => ({ slug }));

type Props = PageProps<'/[locale]/oblast/[slug]'>;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = await read(params);
  const t = await getTranslations();
  return {
    title: t('region.title', { name: t(`regions.${slug}`) }),
    alternates: addressesFor(here(slug), await getLocale()),
  };
}

/** The region pages get their towns and villages in phase 4. */
export default async function Page({ params }: Props) {
  const slug = await read(params);
  const t = await getTranslations();
  return (
    <Shell here={here(slug)}>
      <Stripe tone="red" level={1}>
        {t('region.title', { name: t(`regions.${slug}`) })}
      </Stripe>
      <Parchment tall>
        <Lead>{t('region.soon')}</Lead>
        <Lead>
          <a href={`${addressOf('/', await getLocale())}#Video`}>{t('region.back')}</a>
        </Lead>
      </Parchment>
    </Shell>
  );
}

const here = (slug: RegionSlug): Place => ({
  pathname: '/oblast/[slug]',
  params: { slug },
});

async function read(params: Props['params']) {
  const { slug } = await params;
  if (!isRegion(slug)) notFound();
  return slug;
}
