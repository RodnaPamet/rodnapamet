import {
  correctText,
  listTextVersions,
  openText,
  restoreText,
  showPage,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { itemPage } from '../../../../src/shell/site-map.ts';
import { TextCorrection } from '../../../../src/texts/TextCorrection.tsx';

const HERE = '/popravka/tekst';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('text');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for every text. Which one it is, the address says behind its "#". */
export default function Page() {
  const t = useTranslations('text');
  const profile = useTranslations('profile');
  const language = useLocale();
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>{t('about')}</Lead>
        <p>
          {t.rich('rules', {
            privacy: (words) => <a href={addressOf('/lichni-danni/prinos', language)}>{words}</a>,
          })}
        </p>
        <TextCorrection
          paths={{
            open: openText.path,
            correct: correctText.path,
            versions: listTextVersions.path,
            restore: restoreText.path,
            picture: showPage.path,
          }}
          pages={{
            home: addressOf('/', language),
            places: addressOf('/mesta', language),
            decide: addressOf('/popravki', language),
            item: addressOf(itemPage(''), language),
            team: addressOf('/ekip', language),
          }}
          texts={texts(language)}
          missing={{
            loading: profile('loading'),
            notLoaded: t('notLoaded'),
            again: profile('again'),
            notYou: t('notYou'),
            signIn: profile('signIn'),
          }}
          language={language}
        />
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}

/** Only what the form needs travels to the browser. */
function texts(language: ReturnType<typeof useLocale>) {
  const { answers } = MESSAGES[language].corrections;
  const { versions, picture, own, form, done, ...words } = MESSAGES[language].text;
  const { choose, toChoose, page, back, on, leave, decide, checked, atOnce, later } = words;
  return {
    ...{ choose, toChoose, page, back, on, leave, decide, checked, atOnce, later },
    ...{ picture, own, form, done },
    versions: { ...versions, restore: { ...answers, ...versions.restore } },
  };
}
