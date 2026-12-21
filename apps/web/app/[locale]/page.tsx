import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { Home } from '../../src/home/Home.tsx';
import { addressesFor } from '../../src/shell/places.ts';
import { Shell } from '../../src/shell/Shell.tsx';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('home');
  return { title: { absolute: t('title') }, alternates: addressesFor('/', await getLocale()) };
}

export default function Page() {
  return (
    <Shell here="/">
      <Home />
    </Shell>
  );
}
