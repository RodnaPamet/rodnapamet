import { useLocale, useTranslations } from 'next-intl';
import { Footer, Header, LargeTextSwitch, ScrollMore, ToolLink } from '@rodnapamet/ui';
import mark from '@rodnapamet/ui/assets/brand/mark.webp';
import cloth from '@rodnapamet/ui/assets/textures/red-cloth.webp';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { addressOf } from './places.ts';
import css from './Shell.module.css';
import type { Place } from './site-map.ts';
import { StagingVersion } from './StagingVersion.tsx';

/** The year in which the site was first published. */
const FIRST_YEAR = 2022;

/** Header, footer and everything else that surrounds the content of a page. */
export function Shell({
  here,
  signedIn = false,
  children,
}: {
  readonly here: Place;
  /** In the part for members. The menu then ends with the way out. */
  readonly signedIn?: boolean;
  readonly children: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const home = addressOf('/', locale);
  const link = (part: string, text: string) => ({ href: `${home}#${part}`, text });

  // The browser finds it late, in the styles, and it is the largest thing that most pages show.
  preload(cloth.src, { as: 'image', fetchPriority: 'high' });

  // Where signing in and out happen is decided with the accounts in phase 3.
  const door = link('Login', signedIn ? t('menu.signOut') : t('menu.signIn'));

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
          door,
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
          door,
          { href: addressOf('/lichni-danni', locale), text: t('footer.privacy') },
        ]}
        tools={<div className={css['tools']}>{tools}</div>}
      >
        {t('footer.copyright', { years: `${FIRST_YEAR}-${new Date().getFullYear()}` })}
        <span className={css['dedication']}>{t('footer.dedication')}</span>
        <StagingVersion label={t('site.staging')} />
      </Footer>
      {/* The members' part is made of tools, and there this button would lie over the work. */}
      {!signedIn && <ScrollMore label={t('menu.more')} />}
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
