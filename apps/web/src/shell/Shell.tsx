import { useLocale, useTranslations } from 'next-intl';
import { Footer, Header, LargeTextSwitch, ScrollMore, ToolLink } from '@rodnapamet/ui';
import mark from '@rodnapamet/ui/assets/brand/mark.webp';
import cloth from '@rodnapamet/ui/assets/textures/red-cloth.webp';
import type { ReactNode } from 'react';
import { preload } from 'react-dom';
import { WhenSignedIn } from '../accounts/WhenSignedIn.tsx';
import { addressOf } from './places.ts';
import css from './Shell.module.css';
import type { Place } from './site-map.ts';
import { StagingVersion } from './StagingVersion.tsx';

/** The year in which the site was first published. */
const FIRST_YEAR = 2022;

/** Header, footer and everything else that surrounds the content of a page. */
export function Shell({
  here,
  wayOut,
  children,
}: {
  readonly here: Place;
  /** For the part for members, where it takes the place of the way in. See "MemberShell". */
  readonly wayOut?: ReactNode;
  readonly children: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const home = addressOf('/', locale);
  const collection = <a href={`${home}#Video`}>{t('menu.collection')}</a>;
  const feast = <a href={`${home}#Pedigree`}>{t('menu.feast')}</a>;
  const company = <a href={`${home}#Mission`}>{t('menu.company')}</a>;

  // The browser finds it late, in the styles, and it is the largest thing that most pages show.
  preload(cloth.src, { as: 'image', fetchPriority: 'high' });

  // This page is the same for everybody, so the browser chooses the words that fit its reader.
  const door = wayOut ?? (
    <WhenSignedIn otherwise={<a href={`${home}#Login`}>{t('menu.signIn')}</a>}>
      <a href={addressOf('/moyat-profil', locale)}>{t('menu.profile')}</a>
    </WhenSignedIn>
  );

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
        links={
          <>
            {collection}
            {feast}
            {/* The home page has a short creed of its own. */}
            <a href={here === '/' ? `${home}#About` : addressOf('/veruyu', locale)}>
              {t('menu.creed')}
            </a>
            {company}
            {door}
          </>
        }
        tools={tools}
      />
      <main id="content">{children}</main>
      <Footer
        label={t('footer.label')}
        links={
          <>
            {collection}
            {feast}
            {company}
            {door}
            <a href={addressOf('/lichni-danni', locale)}>{t('footer.privacy')}</a>
          </>
        }
        tools={<div className={css['tools']}>{tools}</div>}
      >
        {t('footer.copyright', { years: `${FIRST_YEAR}-${new Date().getFullYear()}` })}
        <span className={css['dedication']}>{t('footer.dedication')}</span>
        <StagingVersion label={t('site.staging')} />
      </Footer>
      {/* The members' part is made of tools, and there this button would lie over the work. */}
      {!wayOut && <ScrollMore label={t('menu.more')} />}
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
