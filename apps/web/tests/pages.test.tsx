// @vitest-environment jsdom
import path from 'node:path';
import {
  CONSENT_RECORD_YEARS,
  LEAVING_DAYS,
  SESSION_DAYS,
  TAKE_BACK_DAYS,
} from '@rodnapamet/domain';
import { TEXT_SIZE_KEY } from '@rodnapamet/ui';
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { cleanup, screen, within } from '@testing-library/react';
import { isHTTPAccessFallbackError } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import type { ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as layout from '../app/[locale]/layout.tsx';
import * as correction from '../app/[locale]/popravka/page.tsx';
import * as applications from '../app/[locale]/ekip/paziteli/page.tsx';
import * as text from '../app/[locale]/popravka/tekst/page.tsx';
import * as corrections from '../app/[locale]/popravki/page.tsx';
import * as steward from '../app/[locale]/pazitel/page.tsx';
import * as missingPlace from '../app/[locale]/lipsva-myasto/page.tsx';
import * as contribute from '../app/[locale]/prinos/page.tsx';
import * as interview from '../app/[locale]/prinos/interviu/page.tsx';
import * as tell from '../app/[locale]/prinos/zapis/page.tsx';
import * as missingPlaces from '../app/[locale]/ekip/lipsvashti-mesta/page.tsx';
import * as reviews from '../app/[locale]/ekip/pregled/page.tsx';
import * as reports from '../app/[locale]/ekip/signali/page.tsx';
import * as deaths from '../app/[locale]/ekip/pochinali/page.tsx';
import * as requests from '../app/[locale]/ekip/iskaniya/page.tsx';
import * as recoveries from '../app/[locale]/ekip/izgubeni-profili/page.tsx';
import * as callers from '../app/[locale]/ekip/saglasiya/page.tsx';
import * as record from '../app/[locale]/ekip/zapis/page.tsx';
import * as team from '../app/[locale]/ekip/page.tsx';
import * as dataRequest from '../app/[locale]/lichni-danni/iskane/page.tsx';
import * as privacy from '../app/[locale]/lichni-danni/page.tsx';
import * as contributionData from '../app/[locale]/lichni-danni/prinos/page.tsx';
import * as profileData from '../app/[locale]/lichni-danni/profil/page.tsx';
import * as missing from '../app/[locale]/missing/page.tsx';
import * as closed from '../app/[locale]/closed/page.tsx';
import * as profile from '../app/[locale]/moyat-profil/page.tsx';
import * as ways from '../app/[locale]/moyat-profil/vhod/page.tsx';
import * as newPassword from '../app/[locale]/nova-tayna-duma/page.tsx';
import * as archive from '../app/[locale]/arhiv/page.tsx';
import * as places from '../app/[locale]/mesta/page.tsx';
import * as contact from '../app/[locale]/pishi-ni/page.tsx';
import * as confirm from '../app/[locale]/potvardi-adresa/page.tsx';
import * as ownData from '../app/[locale]/moyat-profil/danni/page.tsx';
import * as notifications from '../app/[locale]/moyat-profil/izvestiya/page.tsx';
import * as records from '../app/[locale]/moyat-profil/zapisi/page.tsx';
import * as consents from '../app/[locale]/moyat-profil/saglasiya/page.tsx';
import * as slip from '../app/[locale]/ottegli-saglasie/page.tsx';
import * as confirmRequest from '../app/[locale]/potvardi-iskane/page.tsx';
import * as receipt from '../app/[locale]/signal/page.tsx';
import * as shared from '../app/[locale]/spodeleno/page.tsx';
import * as confirmNews from '../app/[locale]/potvardi-novini/page.tsx';
import * as care from '../app/[locale]/kak-pazim-arhiva/page.tsx';
import * as stopLetters from '../app/[locale]/spri-izvestiyata/page.tsx';
import * as stop from '../app/[locale]/spri-promyanata/page.tsx';
import * as home from '../app/[locale]/page.tsx';
import * as creed from '../app/[locale]/veruyu/page.tsx';
import * as supporters from '../app/[locale]/saratnitsi/page.tsx';
import * as arrival from '../app/[locale]/vhod-s-profil/page.tsx';
import * as phone from '../app/[locale]/vhod-s-telefon/page.tsx';
import * as reminder from '../app/[locale]/zabravena-tayna-duma/page.tsx';
import { routing } from '../src/i18n/routing.ts';
import { OWN_PLACES } from '../src/shell/site-map.ts';
import { visit } from './root-params.ts';
import { show } from './show.tsx';

/** The frame does not look at these: it asks for the language another way. */
const never = Promise.resolve({ locale: '' });

/** These show a stranger nothing, so neither search engines nor other sites are told about them. */
const UNLISTED = new Set<unknown>([
  ...[confirm, confirmNews, confirmRequest, receipt, stop, stopLetters, newPassword, arrival],
  ...[tell, interview],
  ...[profile, ways, consents, ownData, notifications, records, shared],
  ...[team, record, reviews, reports, deaths, requests, recoveries, callers],
  ...[applications, missingPlaces],
]);

/** Next shows the page "not found" when it catches this error. */
const noPage = (error: unknown) => isHTTPAccessFallbackError(error);

beforeEach(() => {
  // The page with the devices asks for them. Here nobody answers.
  vi.stubGlobal('fetch', () => new Promise(() => undefined));
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});

describe('a visitor who can not see the page finds no obstacle', () => {
  const pages = {
    ...{
      home,
      creed,
      contact,
      supporters,
      places,
      privacy,
      profileData,
      contributionData,
      missing,
      closed,
      care,
    },
    ...{ reminder, confirm, newPassword, profile, ways, dataRequest, confirmRequest },
    ...{ records, shared },
  };
  it.each(Object.entries(pages))('on %s', async (_, page) => {
    for (const locale of routing.locales) {
      show(<page.default />, locale);
      document.title = 'РоднаПамет';
      document.documentElement.lang = locale;
      expect(await accessibilityProblems(document.documentElement)).toEqual([]);
      cleanup();
    }
  });
});

describe('every page of a member and of our team has a way out', () => {
  const places = OWN_PLACES.filter((place) => /^\/(?:moyat-profil|ekip)\b/u.test(place));
  it.each(places)('%s', async (place) => {
    const page = (await import(
      path.join(import.meta.dirname, '../app/[locale]', place, 'page.tsx')
    )) as {
      readonly default: ComponentType;
    };
    show(<page.default />);
    // One at the top of wide pages, one in the menu of narrow ones, and one at the foot.
    expect(screen.getAllByRole('button', { name: 'Изход' })).toHaveLength(3);
  });

  it('and there are seventeen of them', () => {
    expect(places).toHaveLength(17);
  });
});

describe('the frame of all pages', () => {
  it('is made in advance for every language', () => {
    expect(layout.generateStaticParams()).toEqual([{ locale: 'bg' }, { locale: 'en' }]);
  });

  it('names the language, and sets the size of the text before anything is drawn', async () => {
    visit('bg');
    const page = await layout.default({ params: never, children: 'Страница' });
    const html = renderToStaticMarkup(page);
    expect(html).toMatch(/^<html lang="bg">/u);
    expect(html.indexOf(TEXT_SIZE_KEY)).toBeGreaterThan(0);
    expect(html.indexOf(TEXT_SIZE_KEY)).toBeLessThan(html.indexOf('<body>Страница'));
  });

  it('describes the site to search engines', async () => {
    visit('en');
    const about = await layout.generateMetadata();
    expect(about.title).toEqual({ default: 'RodnaPamet', template: '%s | RodnaPamet' });
    expect(about.description).toMatch(/Bulgaria/u);
  });

  it('gives other sites a picture to show beside a link, from an address of ours', async () => {
    visit('bg');
    const { metadataBase, openGraph, twitter } = await layout.generateMetadata();
    expect(openGraph).toMatchObject({ siteName: 'РоднаПамет', images: { url: '/share.jpg' } });
    expect(String(metadataBase)).toBe('https://www.rodnapamet.bg/');
    expect(twitter).toEqual({ card: 'summary_large_image' });
  });

  it('does not exist in a language that we do not have', async () => {
    visit('de');
    await expect(layout.default({ params: never, children: null })).rejects.toSatisfy(noPage);
  });
});

it('home has the title of the first site', async () => {
  visit('bg');
  expect(await home.generateMetadata()).toMatchObject({
    title: { absolute: 'РоднаПамет - добре дошли!' },
    alternates: { canonical: '/' },
  });
});

describe('the other pages', () => {
  it.each([
    [creed, 'Верую', '/veruyu', 'Creed', '/en/creed'],
    [contact, 'Пиши ни', '/pishi-ni', 'Write to us', '/en/write-to-us'],
    [supporters, 'Съратници', '/saratnitsi', 'Companions', '/en/companions'],
    [archive, 'Архивът на Родна Памет', '/arhiv', 'The archive of Rodna Pamet', '/en/archive'],
    [places, 'Намери своето село или град', '/mesta', 'Find your village or town', '/en/places'],
    [privacy, 'Лични данни', '/lichni-danni', 'Personal data', '/en/privacy'],
    [
      profileData,
      'Данни в профила ти',
      '/lichni-danni/profil',
      'The data in your profile',
      '/en/privacy/profile',
    ],
    [
      contributionData,
      'Съгласия и принос',
      '/lichni-danni/prinos',
      'Consent and contributions',
      '/en/privacy/contributions',
    ],
    [phone, 'Вход с телефон', '/vhod-s-telefon', 'Sign in by phone', '/en/sign-in-by-phone'],
    [
      reminder,
      'Забравена тайна дума',
      '/zabravena-tayna-duma',
      'Forgotten password',
      '/en/forgotten-password',
    ],
    [
      confirm,
      'Потвърди адреса си',
      '/potvardi-adresa',
      'Confirm your address',
      '/en/confirm-address',
    ],
    [stop, 'Спри промяната', '/spri-promyanata', 'Stop the change', '/en/stop-change'],
    [
      stopLetters,
      'Спри писмата',
      '/spri-izvestiyata',
      'Stop the letters',
      '/en/stop-notifications',
    ],
    [
      confirmNews,
      'Новини от РоднаПамет',
      '/potvardi-novini',
      'News from RodnaPamet',
      '/en/confirm-news',
    ],
    [
      dataRequest,
      'Искане за лични данни',
      '/lichni-danni/iskane',
      'A request about personal data',
      '/en/privacy/request',
    ],
    [
      confirmRequest,
      'Потвърди искането си',
      '/potvardi-iskane',
      'Confirm your request',
      '/en/confirm-request',
    ],
    [
      care,
      'Как пазим архива',
      '/kak-pazim-arhiva',
      'How we look after the archive',
      '/en/how-we-look-after-the-archive',
    ],
    [receipt, 'Вашият сигнал', '/signal', 'Your report', '/en/report'],
    [slip, 'Оттегли съгласие', '/ottegli-saglasie', 'Take a consent back', '/en/withdraw-consent'],
    [consents, 'Съгласия', '/moyat-profil/saglasiya', 'Consents', '/en/my-profile/consents'],
    [records, 'Моите записи', '/moyat-profil/zapisi', 'My items', '/en/my-profile/items'],
    [shared, 'Показано само на теб', '/spodeleno', 'Shown only to you', '/en/shared'],
    [
      notifications,
      'Известия',
      '/moyat-profil/izvestiya',
      'Notifications',
      '/en/my-profile/notifications',
    ],
    [ownData, 'Данните ми', '/moyat-profil/danni', 'My data', '/en/my-profile/my-data'],
    [team, 'За екипа', '/ekip', 'For our team', '/en/team'],
    [correction, 'Предложи поправка', '/popravka', 'Suggest a correction', '/en/correction'],
    [text, 'Поправи текста', '/popravka/tekst', 'Correct the text', '/en/correction/text'],
    [corrections, 'Поправки и версии', '/popravki', 'Corrections and versions', '/en/corrections'],
    [steward, 'Пазители на архива', '/pazitel', 'Stewards of the archive', '/en/steward'],
    [
      applications,
      'Кой иска да е пазител',
      '/ekip/paziteli',
      'Who wants to be a steward',
      '/en/team/stewards',
    ],
    [missingPlace, 'Липсващо място', '/lipsva-myasto', 'A missing place', '/en/missing-place'],
    [contribute, 'Дай на архива', '/prinos', 'Give to the archive', '/en/contribute'],
    [tell, 'Разкажи какво знаеш', '/prinos/zapis', 'Tell us what you know', '/en/contribute/item'],
    [
      interview,
      'Разговор с близък',
      '/prinos/interviu',
      'A talk with someone dear',
      '/en/contribute/interview',
    ],
    [
      missingPlaces,
      'Липсващи места',
      '/ekip/lipsvashti-mesta',
      'Missing places',
      '/en/team/missing-places',
    ],
    [record, 'Кой какво е направил', '/ekip/zapis', 'Who did what', '/en/team/record'],
    [reviews, 'Какво чака преглед', '/ekip/pregled', 'What waits for a review', '/en/team/review'],
    [
      reports,
      'Сигнали за архива',
      '/ekip/signali',
      'Reports about the archive',
      '/en/team/reports',
    ],
    [deaths, 'Кой е починал', '/ekip/pochinali', 'Who has died', '/en/team/deaths'],
    [requests, 'Искания за данни', '/ekip/iskaniya', 'Requests about data', '/en/team/requests'],
    [
      recoveries,
      'Изгубени профили',
      '/ekip/izgubeni-profili',
      'Lost accounts',
      '/en/team/lost-accounts',
    ],
    [
      callers,
      'Съгласия по телефона',
      '/ekip/saglasiya',
      'Consents by telephone',
      '/en/team/consents',
    ],
    [newPassword, 'Нова тайна дума', '/nova-tayna-duma', 'New password', '/en/new-password'],
    [
      arrival,
      'Вход с профил',
      '/vhod-s-profil',
      'Sign in with a profile',
      '/en/sign-in-with-profile',
    ],
    [profile, 'Моят профил', '/moyat-profil', 'My profile', '/en/my-profile'],
    [ways, 'Начини за вход', '/moyat-profil/vhod', 'Ways to sign in', '/en/my-profile/sign-in'],
  ])('have one title and one address in each language', async (page, bg, address, en, english) => {
    visit('bg');
    expect(await page.generateMetadata()).toMatchObject({
      title: bg,
      ...(UNLISTED.has(page)
        ? { robots: { index: false }, openGraph: null, twitter: null }
        : { alternates: { canonical: address, languages: { en: english } } }),
    });
    show(<page.default />, 'bg');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(bg);
    for (const link of screen.getAllByText('English')) {
      expect(link.getAttribute('href')).toBe(english);
    }

    cleanup();
    visit('en');
    expect(await page.generateMetadata()).toMatchObject({ title: en });
    show(<page.default />, 'en');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(en);
  });

  it('say who is responsible and whom to complain to', () => {
    show(<privacy.default />);
    expect(screen.getByText('dom@rodnapamet.bg').getAttribute('href')).toMatch(/^mailto:/u);
    expect(screen.getByText('Комисията за защита на личните данни').getAttribute('href')).toBe(
      'https://www.cpdp.bg',
    );
  });

  it('say what happens to a message, and where it can be written', () => {
    show(<privacy.default />);
    expect(screen.getByText('Пиши ни').getAttribute('href')).toBe('/pishi-ni');
    expect(screen.getByText(/най-много 30 дни/u)).toBeDefined();
    expect(screen.getByText(/броим съобщенията/u)).toBeDefined();
  });

  it('take messages, and name our e-mail for those who prefer it', () => {
    show(<contact.default />, 'en');
    expect(screen.getByText('dom@rodnapamet.bg').getAttribute('href')).toBe(
      'mailto:dom@rodnapamet.bg',
    );
    expect(screen.getByRole('button', { name: 'Send' }).matches(':disabled')).toBe(false);
    expect(screen.getByLabelText<HTMLTextAreaElement>('Message').maxLength).toBe(4000);
    const page = within(screen.getByRole('main'));
    expect(page.getByText('Personal data').getAttribute('href')).toBe('/en/privacy');
  });

  it('find a place by its name, and list all regions and lands', () => {
    show(<places.default />, 'en');
    expect(screen.getByRole('combobox', { name: 'Village or town' }).matches(':disabled')).toBe(
      false,
    );
    expect(screen.getByRole('link', { name: 'Gabrovo' }).getAttribute('href')).toBe(
      '/en/region/gabrovo',
    );
    expect(screen.getByRole('link', { name: 'Macedonia' }).getAttribute('href')).toBe(
      '/en/land/makedoniya',
    );
  });

  it('lead those who want to help to the form', () => {
    show(<supporters.default />, 'en');
    expect(screen.getByRole('link', { name: 'Write to us' }).getAttribute('href')).toBe(
      '/en/write-to-us',
    );
  });

  it('say what we keep about members, and for how long', () => {
    show(<privacy.default />);
    expect(screen.getByText('Данни в профила ти').getAttribute('href')).toBe(
      '/lichni-danni/profil',
    );
    cleanup();
    show(<profileData.default />);
    expect(screen.getByText(`още ${TAKE_BACK_DAYS} дни`, { exact: false })).toBeDefined();
    expect(screen.getByText(/След смърт/u).textContent).toContain(`чакаме ${LEAVING_DAYS} дни`);
    const { idle, longest } = SESSION_DAYS.web;
    const devices = screen.getByText(/За всяко устройство/u).textContent;
    expect(devices).toContain(`след ${idle} дни`);
    expect(devices).toContain(`след ${longest} дни`);
    expect(screen.getByText('Съгласия и принос').getAttribute('href')).toBe('/lichni-danni/prinos');
    cleanup();
    show(<contributionData.default />);
    expect(screen.getByText(`още ${CONSENT_RECORD_YEARS} години`, { exact: false })).toBeDefined();
    expect(screen.getByText(/Когато предложиш поправка/u)).toBeDefined();
    expect(screen.getByText('Данни в профила ти').getAttribute('href')).toBe(
      '/lichni-danni/profil',
    );
  });

  it.each([confirm, confirmRequest, newPassword, profile, ways])(
    'stay out of search if nobody should start there',
    async (page) => {
      visit('bg');
      expect(await page.generateMetadata()).toMatchObject({ robots: { index: false } });
    },
  );

  it('explain what each form is for', () => {
    location.hash = 'a'.repeat(64);
    for (const page of [reminder, confirm, newPassword]) {
      show(<page.default />, 'en');
      const main = within(screen.getByRole('main'));
      expect(main.getByRole('form').previousSibling?.textContent).toMatch(/password/u);
      cleanup();
    }
    location.hash = '';
  });
});

it('an unknown address gets our own page, which leads home and stays out of search', async () => {
  visit('bg');
  expect(await missing.generateMetadata()).toEqual({
    title: 'Няма такава страница',
    robots: { index: false },
  });
  show(<missing.default />);
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Няма такава страница');
  expect(screen.getByText('Към началото').getAttribute('href')).toBe('/');
});

it('a closed site says so', async () => {
  visit('bg');
  expect(await closed.generateMetadata()).toEqual({
    title: 'Сайтът е затворен за малко',
    robots: { index: false },
  });
  show(<closed.default />);
  const title = screen.getByRole('heading', { level: 1 }).textContent;
  expect(title).toBe('Сайтът е затворен за малко');
});
