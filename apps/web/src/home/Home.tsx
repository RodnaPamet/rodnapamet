import {
  FormColumn,
  Lead,
  Parchment,
  PhotoSection,
  RegionMap,
  RibbonButton,
  Alert,
  Stripe,
  TextField,
  VideoFrame,
} from '@rodnapamet/ui';
import logo from '@rodnapamet/ui/assets/brand/logo.webp';
import { useLocale, useTranslations } from 'next-intl';
import Image, { getImageProps } from 'next/image';
import type { ReactNode } from 'react';
import { MEDIA } from '../media.ts';
import { REGION_SLUGS } from '../regions.ts';
import { addressOf } from '../shell/places.ts';
import css from './Home.module.css';
import { Meadow } from './Meadow.tsx';

/** Replaced by our own form in step 2.7. */
const IDEAS_FORM =
  'https://docs.google.com/forms/d/e/1FAIpQLSfOCtzUHJOgJ3qpH8-CyAzJbphh5xbMACM9Jue__td3C1fRKw/viewform';

const TEAM = ['ivo', 'stefan', 'tosha', 'dancho', 'veli', 'ivan', 'dobri'] as const;

const linkTo = (href: string) =>
  function link(text: ReactNode) {
    return <a href={href}>{text}</a>;
  };

/** The home page: the parts, their order and their anchors are those of the first site. */
export function Home() {
  const t = useTranslations('home');
  const menu = useTranslations('menu');
  return (
    <>
      <Meadow film={MEDIA.meadow} pauseLabel={t('meadowPause')} playLabel={t('meadowPlay')}>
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
        <Lead>{t('supporters.call')}</Lead>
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
      <PhotoSection backdrop={<Image src={MEDIA.forest} alt="" fill sizes="100vw" quality={45} />}>
        <Logo />
      </PhotoSection>

      <Stripe tone="red" id="Login">
        {menu('signIn')}
      </Stripe>
      <SignIn />

      <Stripe tone="red" id="Register">
        {t('register.title')}
      </Stripe>
      <Register />

      <Stripe tone="green" id="App">
        {t('app.title')}
      </Stripe>
      <Parchment>
        <Lead>{t('app.call')}</Lead>
        <Lead strong>{t('app.soon')}</Lead>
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
  const regions = useTranslations('regions');
  const locale = useLocale();
  const links = REGION_SLUGS.map((slug) => ({
    slug,
    name: regions(slug),
    href: addressOf({ pathname: '/oblast/[slug]', params: { slug } }, locale),
  })).toSorted((a, b) => a.name.localeCompare(b.name, 'bg'));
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
      <RegionMap label={map('label')} listLabel={map('list')} regions={links} />
      <Lead>{t.rich('remember', { link: linkTo('#App') })}</Lead>
    </Parchment>
  );
}

/** Two drawings of the old letters, one for wide and one for tall screens. */
function Letters() {
  const wide = getImageProps({ ...MEDIA.letters.wide, alt: '', sizes: '100vw' }).props;
  const tall = getImageProps({ ...MEDIA.letters.tall, alt: '', sizes: '100vw' }).props;
  return (
    <picture>
      <source media="(orientation: portrait)" srcSet={tall.srcSet} sizes="100vw" />
      <img {...wide} alt="" />
    </picture>
  );
}

function Team() {
  const t = useTranslations('home.team');
  return (
    <Parchment>
      <Lead strong>{t.rich('join', { link: linkTo(IDEAS_FORM) })}</Lead>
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

/** Both forms open with accounts, in step 3.1. Until then they show what is to come. */
function SignIn() {
  const t = useTranslations('home.signIn');
  return (
    <Parchment>
      <Alert>{t('soon')}</Alert>
      <FormColumn disabled>
        <TextField label={t('email')} name="email" type="email" autoComplete="username" />
        <TextField
          label={t('passwordLabel')}
          name="password"
          type="password"
          autoComplete="current-password"
        />
        <RibbonButton type="submit">{t('submit')}</RibbonButton>
      </FormColumn>
    </Parchment>
  );
}

function Register() {
  const t = useTranslations('home.register');
  return (
    <Parchment>
      <Alert>{t('soon')}</Alert>
      <FormColumn disabled>
        <TextField label={t('name')} name="name" autoComplete="name" />
        <TextField label={t('email')} name="email" type="email" autoComplete="username" />
        <TextField
          label={t('passwordLabel')}
          name="password"
          type="password"
          autoComplete="new-password"
        />
        <TextField label={t('repeat')} name="repeat" type="password" autoComplete="new-password" />
        <RibbonButton type="submit">{t('submit')}</RibbonButton>
      </FormColumn>
    </Parchment>
  );
}
