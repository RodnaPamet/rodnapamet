import { Lead, Parchment, PhotoSection, RegionMap, Stripe, VideoFrame } from '@rodnapamet/ui';
import logo from '@rodnapamet/ui/assets/brand/logo.webp';
import { useLocale, useTranslations } from 'next-intl';
import Image, { getImageProps } from 'next/image';
import type { ReactNode } from 'react';
import { Account } from '../accounts/Account.tsx';
import { WhenSignedIn } from '../accounts/WhenSignedIn.tsx';
import { MEDIA } from '../media.ts';
import { Letters } from '../shell/Letters.tsx';
import { addressOf } from '../shell/places.ts';
import { useLandLinks, useRegionLinks } from '../shell/region-links.ts';
import css from './Home.module.css';
import { Meadow } from './Meadow.tsx';

const TEAM = ['ivo', 'stefan', 'tosha', 'dancho', 'veli', 'ivan', 'dobri'] as const;

const linkTo = (href: string) =>
  function link(text: ReactNode) {
    return <a href={href}>{text}</a>;
  };

/** The home page: the parts, their order and their anchors are those of the first site. */
export function Home() {
  const t = useTranslations('home');
  const menu = useTranslations('menu');
  const account = useTranslations('account');
  const supporters = addressOf('/saratnitsi', useLocale());
  return (
    <>
      <Meadow
        film={MEDIA.meadow.film}
        still={getImageProps({ ...MEDIA.meadow.still, alt: '', quality: 55 }).props.src}
        pauseLabel={t('meadowPause')}
        playLabel={t('meadowPlay')}
      >
        <h1 className={css['logo']}>
          <Logo eager />
        </h1>
      </Meadow>

      <Stripe tone="red" id="Video">
        {menu('collection')}
      </Stripe>
      <Collection />

      <Stripe tone="red" id="Pedigree">
        {menu('feast')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('feast.about')}</Lead>
      </Parchment>

      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters />} />

      <Stripe tone="red" id="About">
        {menu('creed')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('creed.belief')}</Lead>
        <Image {...MEDIA.house} alt={t('creed.house')} className={css['house']} />
        <Lead strong>
          <i>{t('creed.ask')}</i>
        </Lead>
      </Parchment>

      <Stripe tone="green" id="Team">
        {t('team.title')}
      </Stripe>
      <Team />

      <Stripe tone="green" id="Supporters">
        {t('supporters.title')}
      </Stripe>
      <Parchment>
        <Lead>{t.rich('supporters.call', { link: linkTo(supporters) })}</Lead>
      </Parchment>

      <Stripe tone="red" id="Mission">
        {menu('company')}
      </Stripe>
      <Parchment>
        <Lead>
          {t.rich('company.motto', {
            em: (text) => (
              <b>
                <i>{text}</i>
              </b>
            ),
          })}
        </Lead>
      </Parchment>

      <Stripe tone="green" />
      <PhotoSection backdrop={<Image src={MEDIA.forest} alt="" fill sizes="100vw" quality={55} />}>
        <Logo />
      </PhotoSection>

      <Stripe tone="red" id="Login">
        {account('signIn.title')}
      </Stripe>
      <SignIn />

      <Stripe tone="red" id="Register">
        {account('signUp.title')}
      </Stripe>
      <SignUp />

      <Stripe tone="green" id="App">
        {t('app.title')}
      </Stripe>
      <Parchment>
        <Lead>{t('app.call')}</Lead>
        <Lead strong>{t('app.soon')}</Lead>
        <Account way="news">
          <Lead>{account('news.how')}</Lead>
        </Account>
      </Parchment>
      <Stripe tone="red" />
    </>
  );
}

function Logo({ eager = false }: { readonly eager?: boolean }) {
  const t = useTranslations('site');
  return <Image src={logo} alt={t('name')} loading={eager ? 'eager' : 'lazy'} unoptimized />;
}

function Collection() {
  const t = useTranslations('home.collection');
  const map = useTranslations('map');
  const locale = useLocale();
  return (
    <Parchment>
      <VideoFrame label={t('film')}>
        {MEDIA.film.map((source) => (
          <source key={source.src} {...source} />
        ))}
      </VideoFrame>
      <Lead strong>{t('aim')}</Lead>
      <Lead>{t.rich('what', { break: () => <br /> })}</Lead>
      <Lead>{t('how')}</Lead>
      <p>{t('map')}</p>
      <RegionMap
        label={map('label')}
        listLabel={map('list')}
        regions={useRegionLinks()}
        beyond={{ label: map('beyond'), names: useLandLinks() }}
      />
      <p>
        <a href={addressOf('/mesta', locale)}>{t('find')}</a>
      </p>
      <p>
        <a href={addressOf('/arhiv', locale)}>{t('archive')}</a>
      </p>
      <Lead>{t.rich('remember', { link: linkTo('#App') })}</Lead>
    </Parchment>
  );
}

function Team() {
  const t = useTranslations('home.team');
  const contact = addressOf('/pishi-ni', useLocale());
  return (
    <Parchment>
      <Lead strong>{t.rich('join', { link: linkTo(contact) })}</Lead>
      <Lead strong>{t('us')}</Lead>
      <ul className={css['team']}>
        {TEAM.map((person) => (
          <li key={person}>
            <b>{t(`people.${person}.name`)}</b>
            {t(`people.${person}.role`)}
          </li>
        ))}
      </ul>
    </Parchment>
  );
}

function SignIn() {
  const t = useTranslations('home.signIn');
  const locale = useLocale();
  return (
    <Parchment>
      <WhenSignedIn>
        <Lead strong>
          {t.rich('already', { link: linkTo(addressOf('/moyat-profil', locale)) })}
        </Lead>
      </WhenSignedIn>
      <Account way="signIn" />
      <p>
        <a href={addressOf('/zabravena-tayna-duma', locale)}>{t('forgotten')}</a>
      </p>
      <p>
        <a href={addressOf('/vhod-s-telefon', locale)}>{t('phone')}</a>
      </p>
    </Parchment>
  );
}

function SignUp() {
  const t = useTranslations('home.signUp');
  const phone = addressOf('/vhod-s-telefon', useLocale());
  return (
    <Parchment>
      <Account way="signUp" />
      <p>{t.rich('phone', { phone: linkTo(phone) })}</p>
    </Parchment>
  );
}
