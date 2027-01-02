import {
  ACCOUNT_LIMITS,
  changeName,
  endSession,
  getProfile,
  listSessions,
  signOut,
} from '@rodnapamet/contracts';
import { LEAVING_DAYS } from '@rodnapamet/domain';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { Profile } from '../../../src/accounts/Profile.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { addressOf } from '../../../src/shell/places.ts';
import { unlisted } from '../../../src/shell/unlisted.ts';

const HERE = '/moyat-profil';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('profile'))('title'));
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('profile');
  const about = useTranslations('profile.about');
  const suspended = useTranslations('profile.suspended');
  const device = useTranslations('profile.devices');
  const consents = useTranslations('consents.own');
  const notifications = useTranslations('notifications');
  const ownData = useTranslations('ownData');
  const records = useTranslations('records');
  const team = useTranslations('team');
  const locale = useLocale();
  const ways = addressOf('/moyat-profil/vhod', locale);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Profile
          paths={{ profile: getProfile.path, name: changeName.path }}
          home={addressOf('/', locale)}
          language={locale}
          longest={ACCOUNT_LIMITS.name}
          texts={{
            loading: t('loading'),
            notLoaded: t('notLoaded'),
            again: t('again'),
            notYou: t('notYou'),
            signIn: t('signIn'),
            hello: t('hello', { name: '{name}' }),
            changeName: t('changeName'),
            close: t('close'),
            nameChanged: t('nameChanged'),
            young: t('young', { day: '{day}', email: OUR_EMAIL }),
            leaving: t('leaving', { day: '{day}' }),
            tooYoung: t('tooYoung', { email: OUR_EMAIL }),
            tooYoungToStay: t('tooYoungToStay', { days: LEAVING_DAYS }),
          }}
          suspended={{
            until: suspended('until', { day: '{day}' }),
            open: suspended('open'),
            law: suspended('law'),
            rules: suspended('rules'),
            report: suspended('report'),
            team: suspended('team'),
            objection: suspended('objection', { day: '{day}', email: OUR_EMAIL }),
          }}
          form={{
            title: about('title'),
            name: about('name'),
            nameHint: about('nameHint'),
            submit: about('submit'),
            sending: about('sending'),
            failed: t('failed'),
            wrong: {
              name: about('wrong.name'),
              bornOn: about('wrong.bornOn'),
              egn: about('wrong.egn'),
            },
          }}
          birthday={{
            texts: {
              label: about('birthday'),
              day: about('day'),
              month: about('month'),
              year: about('year'),
            },
            hint: about('birthdayHint'),
          }}
          devices={{
            paths: { all: listSessions.path, one: endSession.path, current: signOut.path },
            texts: {
              unknown: device('unknown'),
              current: device('current'),
              lastUsed: device('lastUsed'),
              end: device('end'),
              endOthers: device('endOthers'),
              signOut: device('signOut'),
              ended: device('ended'),
              failed: t('failed'),
            },
            children: (
              <Lead>{device.rich('about', { ways: (words) => <a href={ways}>{words}</a> })}</Lead>
            ),
          }}
          items={{ href: addressOf('/moyat-profil/zapisi', locale), title: records('title') }}
          team={{ href: addressOf('/ekip', locale), title: team('title') }}
          news={
            <Lead>
              {t.rich('broughtOver', {
                link: (words) => <a href={addressOf('/lichni-danni/profil', locale)}>{words}</a>,
              })}
            </Lead>
          }
        >
          <Lead strong>{t('welcome')}</Lead>
          <Lead>{about('why')}</Lead>
        </Profile>
        <p>
          <a href={addressOf('/moyat-profil/izvestiya', locale)}>{notifications('title')}</a>
        </p>
        <p>
          <a href={addressOf('/moyat-profil/saglasiya', locale)}>{consents('link')}</a>
        </p>
        <p>
          <a href={addressOf('/moyat-profil/danni', locale)}>{ownData('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
