import {
  confirmDeath,
  decideRecognition,
  getProfile,
  listDeaths,
  listRecognitionsToDecide,
  openDeath,
  openRecognition,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { FIRST_PICTURE } from '../../../../src/recognised/first-picture.ts';
import { addressOf } from '../../../../src/shell/places.ts';
import { itemPage } from '../../../../src/shell/site-map.ts';
import { Deaths } from '../../../../src/team/Deaths.tsx';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/ekip/pochinali';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('deathDesk'))('title'));
}

/** The same page for everybody. The API gives the names only to our team. */
export default function Page() {
  const t = useTranslations('deathDesk');
  const inTeam = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const record = addressOf('/ekip/zapis', language);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>{t.rich('about', { record: (words) => <a href={record}>{words}</a> })}</Lead>
        <Deaths
          profile={getProfile.path}
          home={addressOf('/', language)}
          paths={{
            list: listDeaths.path,
            open: openDeath.path,
            confirm: confirmDeath.path,
            recognised: listRecognitionsToDecide.path,
            openRecognised: openRecognition.path,
            decide: decideRecognition.path,
            views: FIRST_PICTURE,
            items: addressOf(itemPage(''), language),
          }}
          language={language}
          roles={MESSAGES[language].reviewDesk.told.roles}
          texts={MESSAGES[language].deathDesk}
          missing={{
            loading: inTeam('loading'),
            notLoaded: inTeam('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
            notTeam: inTeam('notTeam'),
          }}
        />
        <p>
          <a href={team}>{inTeam('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
