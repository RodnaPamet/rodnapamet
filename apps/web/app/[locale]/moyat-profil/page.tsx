import { endSession, listSessions, signOut } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Devices } from '../../../src/accounts/Devices.tsx';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';

const HERE = '/moyat-profil';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('profile');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('profile');
  const text = useTranslations('profile.devices');
  const locale = useLocale();
  const forgotten = addressOf('/zabravena-tayna-duma', locale);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Devices
          paths={{ all: listSessions.path, one: endSession.path, current: signOut.path }}
          home={addressOf('/', locale)}
          language={locale}
          texts={{
            loading: text('loading'),
            notLoaded: text('notLoaded'),
            again: text('again'),
            notYou: text('notYou'),
            signIn: text('signIn'),
            unknown: text('unknown'),
            current: text('current'),
            lastUsed: text('lastUsed'),
            end: text('end'),
            endOthers: text('endOthers'),
            signOut: text('signOut'),
            ended: text('ended'),
            failed: text('failed'),
          }}
        >
          <Lead strong>{t('welcome')}</Lead>
          <Lead>{t.rich('about', { forgotten: (words) => <a href={forgotten}>{words}</a> })}</Lead>
        </Devices>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
