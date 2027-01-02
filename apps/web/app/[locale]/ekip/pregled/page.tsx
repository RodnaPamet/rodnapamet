import { wordsOfRecord } from '@rodnapamet/core/console/texts';
import {
  confirmDeath,
  coverInReview,
  decideReview,
  getProfile,
  listReviews,
  openReview,
  readReviewedPage,
  showReviewedFile,
  takeReview,
  sealItem,
  takeDownItem,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { RETURNED } from '../../../../src/contribute/returned/words.ts';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { Reviews } from '../../../../src/reviews/Reviews.tsx';
import { addressOf } from '../../../../src/shell/places.ts';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/ekip/pregled';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('reviewDesk'))('title'));
}

/** The same page for everybody. The API shows what was brought only to those of us who may look at it. */
export default function Page() {
  const t = useTranslations('reviewDesk');
  const inTeam = useTranslations('team');
  const profile = useTranslations('profile');
  const language = useLocale();
  const team = addressOf('/ekip', language);
  const record = addressOf('/ekip/zapis', language);
  const { reviewDesk, item, tell, interview } = MESSAGES[language];
  const { grounds, causes } = wordsOfRecord(language);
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
        <Reviews
          profile={getProfile.path}
          home={addressOf('/', language)}
          paths={{
            list: listReviews.path,
            taking: takeReview.path,
            review: openReview.path,
            view: showReviewedFile.path,
            page: readReviewedPage.path,
            covers: coverInReview.path,
            decision: decideReview.path,
            takedown: takeDownItem.path,
            seal: sealItem.path,
            death: confirmDeath.path,
            team,
          }}
          language={language}
          texts={{
            ...reviewDesk,
            kinds: item.kinds,
            calendar: item.calendar,
            dates: tell.dates,
            forms: interview.form.forms,
            stories: interview.form.stories,
            questions: interview.questions,
            relations: interview.speakers.relations,
            player: interview.player,
            returns: RETURNED[language].reasons,
            covers: RETURNED[language].covered.reasons,
            grounds,
            causes,
          }}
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
