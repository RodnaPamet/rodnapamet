import { listOwnMissingPlaces, searchPlaces, tellOfMissingPlace } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { Missing } from '../../../src/missing-places/Missing.tsx';
import { pickerWords } from '../../../src/places/picker-words.ts';
import { SOURCES } from '../../../src/places/sources.tsx';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { allSettled } from '../../../src/shell/site-map.ts';

const HERE = '/lipsva-myasto';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('missingPlace');
  return {
    title: t('title'),
    description: t('about'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody. What somebody has told us before comes from the API. */
export default function Page() {
  const t = useTranslations('missingPlace');
  const profile = useTranslations('profile');
  const places = useTranslations('places');
  const locale = useLocale();
  const { form, told } = MESSAGES[locale].missingPlace;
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
            search: (words) => <a href={addressOf('/mesta', locale)}>{words}</a>,
            privacy: (words) => <a href={addressOf('/lichni-danni/prinos', locale)}>{words}</a>,
          })}
        </p>
        <Missing
          paths={{
            own: listOwnMissingPlaces.path,
            tell: tellOfMissingPlace.path,
            search: searchPlaces.path,
          }}
          pages={{
            home: addressOf('/', locale),
            town: addressOf(allSettled('town'), locale),
            village: addressOf(allSettled('village'), locale),
          }}
          texts={{ form, told }}
          words={{ ...pickerWords(locale), label: form.near, hint: form.nearHint }}
          missing={{
            loading: t('loading'),
            notLoaded: t('notLoaded'),
            again: profile('again'),
            notYou: t('notYou'),
            signIn: profile('signIn'),
          }}
          locale={locale}
        />
        <p>
          <small>{places.rich('sources', SOURCES)}</small>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
