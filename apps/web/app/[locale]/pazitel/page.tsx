import {
  applyForStewardship,
  hideStewardName,
  listOwnStewardships,
  openPlacePage,
  stepDown,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { allSettled } from '../../../src/shell/site-map.ts';
import { Stewardship } from '../../../src/stewards/Stewardship.tsx';

const HERE = '/pazitel';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('stewardship');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** Who wants to look after the archive of a place asks here, and finds here what they look after. */
export default function Page() {
  const t = useTranslations('stewardship');
  const profile = useTranslations('profile');
  const language = useLocale();
  const { choose, toChoose, notNow, wish, yours, asked } = MESSAGES[language].stewardship;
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
        <Stewardship
          paths={{
            own: listOwnStewardships.path,
            open: openPlacePage.path,
            apply: applyForStewardship.path,
            hide: hideStewardName.path,
            leave: stepDown.path,
          }}
          pages={{
            home: addressOf('/', language),
            places: addressOf('/mesta', language),
            corrections: addressOf('/popravki', language),
            town: addressOf(allSettled('town'), language),
            village: addressOf(allSettled('village'), language),
          }}
          texts={{ choose, toChoose, notNow, wish, yours, asked }}
          missing={{
            loading: t('loading'),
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
