import { useLocale, useTranslations } from 'next-intl';
import { Footer, Header, LargeTextSwitch, ScrollMore, ToolLink } from '@rodnapamet/ui';
import mark from '@rodnapamet/ui/assets/brand/mark.webp';
import type { ReactNode } from 'react';
import { addressOf } from './places.ts';
import css from './Shell.module.css';
import type { Place } from './site-map.ts';
import { StagingVersion } from './StagingVersion.tsx';

/** The year in which the site was first published. */
const FIRST_YEAR = 2022;

/** Header, footer and everything else that surrounds the content of a page. */
export function Shell({ here, children }: { readonly here: Place; readonly children: ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();
  const home = addressOf('/', locale);
  const link = (part: string, text: string) => ({ href: `${home}#${part}`, text });

  const tools = (
    <>
      <LargeTextSwitch sign={t('tools.largeTextSign')} label={t('tools.largeText')} />
      <OtherLanguage here={here} />
    </>
  );

  return (
    <>
      <a href="#content" className={css['skip']}>
        {t('site.skip')}
      </a>
      <Header
        home={{ href: home, label: t('site.home'), mark: mark.src }}
        menuLabel={t('menu.label')}
        links={[
          link('Video', t('menu.collection')),
          link('Pedigree', t('menu.feast')),
          // The home page has a short creed of its own.
          here === '/'
            ? link('About', t('menu.creed'))
            : { href: addressOf('/veruyu', locale), text: t('menu.creed') },
          link('Mission', t('menu.company')),
          link('Login', t('menu.signIn')),
        ]}
        tools={tools}
      />
      <main id="content">{children}</main>
      <Footer
        label={t('footer.label')}
        links={[
          link('Video', t('menu.collection')),
          link('Pedigree', t('menu.feast')),
          link('Mission', t('menu.company')),
          link('Login', t('menu.signIn')),
          { href: addressOf('/lichni-danni', locale), text: t('footer.privacy') },
        ]}
        tools={<div className={css['tools']}>{tools}</div>}
      >
        {t('footer.copyright', { years: `${FIRST_YEAR}-${new Date().getFullYear()}` })}
        <span className={css['dedication']}>{t('footer.dedication')}</span>
        <StagingVersion label={t('site.staging')} />
      </Footer>
      <ScrollMore label={t('menu.more')} />
    </>
  );
}

/** A link to this same page in the other language. */
function OtherLanguage({ here }: { readonly here: Place }) {
  const t = useTranslations('tools');
  const other = useLocale() === 'bg' ? 'en' : 'bg';
  return (
    <ToolLink href={addressOf(here, other)} language={other}>
      {t('otherLanguage')}
    </ToolLink>
  );
}
