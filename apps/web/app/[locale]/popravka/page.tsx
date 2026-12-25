import { listOwnCorrections, openPlacePage, suggestCorrection } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { Correction } from '../../../src/corrections/Correction.tsx';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { allSettled } from '../../../src/shell/site-map.ts';

const HERE = '/popravka';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('correction');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for every place. Which one it is, the address says behind its "#". */
export default function Page() {
  const t = useTranslations('correction');
  const profile = useTranslations('profile');
  const language = useLocale();
  const { form, changes, own, names, choose, toChoose, place, decide, done } =
    MESSAGES[language].correction;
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
            contact: (words) => <a href={addressOf('/pishi-ni', language)}>{words}</a>,
            privacy: (words) => <a href={addressOf('/lichni-danni/prinos', language)}>{words}</a>,
          })}
        </p>
        <Correction
          paths={{
            open: openPlacePage.path,
            suggest: suggestCorrection.path,
            own: listOwnCorrections.path,
          }}
          pages={{
            home: addressOf('/', language),
            places: addressOf('/mesta', language),
            decide: addressOf('/popravki', language),
            town: addressOf(allSettled('town'), language),
            village: addressOf(allSettled('village'), language),
          }}
          texts={{ choose, toChoose, place, decide, done, form, changes, own }}
          words={{ ...names, languages: MESSAGES[language].settlement.languages }}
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
