import '@rodnapamet/ui/styles.css';
import { TEXT_SIZE_SCRIPT } from '@rodnapamet/ui';
import type { Metadata, Viewport } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import { routing } from '../../src/i18n/routing.ts';
import { SITE_URL } from '../../src/shell/places.ts';
import share from '../../src/shell/share.jpg';

export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));

export const viewport: Viewport = { themeColor: '#cf2411', viewportFit: 'cover' };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('site');
  return {
    metadataBase: SITE_URL,
    title: { default: t('name'), template: `%s | ${t('name')}` },
    description: t('description'),
    // What other sites and Viber show beside a link to us. The title is that of each page.
    openGraph: {
      type: 'website',
      siteName: t('name'),
      images: { url: share.src, width: share.width, height: share.height, alt: t('share') },
    },
    twitter: { card: 'summary_large_image' },
  };
}

export default async function Layout({ children }: LayoutProps<'/[locale]'>) {
  return (
    // The script below may set the text size before React looks at the page.
    <html lang={await getLocale()} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEXT_SIZE_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
