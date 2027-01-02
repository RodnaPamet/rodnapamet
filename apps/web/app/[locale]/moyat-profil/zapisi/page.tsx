import {
  answerRecognition,
  listLinks,
  listOwnItems,
  listOwnTextCorrections,
  listRecognitions,
  sumUpOwnItems,
  withdrawLink,
} from '@rodnapamet/contracts';
import { Alert, Lead, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { Records } from '../../../../src/records/Records.tsx';
import { FIRST_PICTURE } from '../../../../src/recognised/first-picture.ts';
import { addressOf } from '../../../../src/shell/places.ts';
import { itemPage } from '../../../../src/shell/site-map.ts';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/moyat-profil/zapisi';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('records'))('title'));
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('records');
  const contribute = useTranslations('contribute');
  const profile = useTranslations('profile');
  const language = useLocale();
  const { contribute: words, records } = MESSAGES[language];
  const { sums, counting, drafts, sent, opened, give, corrections, recognised } = records;
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Records
        paths={{
          ...{ sum: sumUpOwnItems.path, list: listOwnItems.path },
          ...{ links: listLinks.path, withdraw: withdrawLink.path },
          corrections: listOwnTextCorrections.path,
          ...{ recognised: listRecognitions.path, answer: answerRecognition.path },
          views: FIRST_PICTURE,
        }}
        pages={{
          home: addressOf('/', language),
          bring: addressOf('/prinos', language),
          tell: addressOf('/prinos/zapis', language),
          interview: addressOf('/prinos/interviu', language),
          shown: addressOf(itemPage(''), language),
          shared: addressOf('/spodeleno', language),
          correct: addressOf('/popravka/tekst', language),
        }}
        texts={{
          new: records.new,
          sums,
          counting,
          drafts,
          sent,
          opened,
          give,
          corrections,
          recognised,
        }}
        items={words.items}
        missing={{
          loading: contribute('loading'),
          notLoaded: contribute('notLoaded'),
          again: profile('again'),
          notYou: contribute('notYou'),
          signIn: profile('signIn'),
        }}
        language={language}
      >
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <Lead>{t('about')}</Lead>
      </Records>
      <Stripe tone="red" />
    </MemberShell>
  );
}
