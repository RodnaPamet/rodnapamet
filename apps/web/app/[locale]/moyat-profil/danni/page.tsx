import { copyAccount, getAccount, leave, signOut } from '@rodnapamet/contracts';
import { FRESH_MINUTES, LEAVING_DAYS } from '@rodnapamet/domain';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OwnData } from '../../../../src/accounts/OwnData.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { addressOf } from '../../../../src/shell/places.ts';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/moyat-profil/danni';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('ownData'))('title'));
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('ownData');
  const profile = useTranslations('profile');
  const account = useTranslations('account');
  const ways = useTranslations('ways');
  const language = useLocale();
  const home = addressOf('/', language);
  const details = addressOf('/lichni-danni/profil', language);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>{t.rich('about', { link: (words) => <a href={details}>{words}</a> })}</Lead>
        <OwnData
          paths={{
            account: getAccount.path,
            copy: copyAccount.path,
            departure: leave.path,
            session: signOut.path,
          }}
          doors={{ home, email: `${home}#Login`, phone: addressOf('/vhod-s-telefon', language) }}
          language={language}
          texts={{
            loading: t('loading'),
            notLoaded: t('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
            copy: t('copy'),
            copying: t('copying'),
            copied: t('copied'),
            copyMore: t('copyMore', { count: '{count}' }),
            copyWithout: t('copyWithout', { email: OUR_EMAIL }),
            save: t('save'),
            tooMany: account('tooMany'),
            leave: t('leave'),
            leaveTitle: t('leaveTitle'),
            leaveHow: t('leaveHow', { days: LEAVING_DAYS }),
            leaving: t('leaving', { day: '{day}' }),
            leavingWithout: t('leavingWithout', { day: '{day}' }),
            remains: t('remains'),
            remainsGo: t('remainsGo'),
            remainsStay: t('remainsStay'),
            remainsStayHow: t('remainsStayHow', { count: '{count}' }),
            remainsOpen: t('remainsOpen'),
            stay: t('stay'),
            sending: t('sending'),
            stays: t('stays'),
            failed: profile('failed'),
            close: profile('close'),
            signInAgain: ways('signInAgain'),
            signInAgainHow: t('signInAgainHow', { minutes: FRESH_MINUTES }),
          }}
          aboutCopy={
            <>
              <Lead strong>{t('copyTitle')}</Lead>
              <Lead>{t('copyAbout')}</Lead>
            </>
          }
          aboutLeaving={
            <>
              <Lead strong>{t('leaveTitle')}</Lead>
              <Lead>{t('leaveAbout', { days: LEAVING_DAYS })}</Lead>
            </>
          }
        />
        <p>
          <a href={addressOf('/moyat-profil', language)}>{profile('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
