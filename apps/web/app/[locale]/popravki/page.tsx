import {
  decideCorrection,
  decideTextCorrection,
  getProfile,
  listCorrections,
  listTextCorrections,
  listVersions,
  openPlacePage,
  restoreVersion,
  playPart,
  showPage,
} from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { Desk } from '../../../src/corrections/Desk.tsx';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { allSettled } from '../../../src/shell/site-map.ts';

const HERE = '/popravki';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('corrections');
  return {
    title: t('title'),
    alternates: addressesFor(HERE, await getLocale()),
    robots: { index: false },
  };
}

/** Where stewards and our team decide. The place that it is about, if any, stands behind the "#". */
export default function Page() {
  const t = useTranslations('corrections');
  const profile = useTranslations('profile');
  const language = useLocale();
  const { corrections, correction, interview, settlement, text } = MESSAGES[language];
  const { answers, waiting, versions, texts } = corrections;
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
        <Desk
          paths={{
            profile: getProfile.path,
            open: openPlacePage.path,
            list: listCorrections.path,
            decide: decideCorrection.path,
            versions: listVersions.path,
            restore: restoreVersion.path,
            listTexts: listTextCorrections.path,
            decideText: decideTextCorrection.path,
            picture: showPage.path,
            sound: playPart.path,
          }}
          pages={{
            home: addressOf('/', language),
            here: addressOf(HERE, language),
            team: addressOf('/ekip', language),
            town: addressOf(allSettled('town'), language),
            village: addressOf(allSettled('village'), language),
            text: addressOf('/popravka/tekst', language),
          }}
          texts={{
            notYours: corrections.notYours,
            all: corrections.all,
            place: correction.place,
            changes: correction.changes,
            waiting: {
              ...waiting,
              sent: correction.own.sent,
              accept: { ...answers, ...waiting.accept },
              decline: { ...answers, ...waiting.decline },
            },
            ofTexts: {
              ...waiting,
              ...texts,
              names: { page: text.page.name, sound: text.sound.name },
              player: interview.player,
              sent: correction.own.sent,
              accept: { ...answers, ...waiting.accept, ...texts.accept },
              decline: { ...answers, ...waiting.decline, ...texts.decline },
            },
            versions: { ...versions, restore: { ...answers, ...versions.restore } },
          }}
          words={{ ...correction.names, languages: settlement.languages }}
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
