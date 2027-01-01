import {
  addGiver,
  agreeToRecording,
  askToHear,
  keepDraft,
  keepInterview,
  openOwnItem,
  openTranscript,
  removeFile,
  removeItem,
  searchPlaces,
  sendItem,
  showFile,
  takeItemBack,
} from '@rodnapamet/contracts';
import { textToAsk } from '@rodnapamet/core/consent/texts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { Guide } from '../../../../src/contribute/recording/Guide.tsx';
import { Recording } from '../../../../src/contribute/recording/Recording.tsx';
import { ofRecordings } from '../../../../src/contribute/recording/texts.ts';
import { pickerWords } from '../../../../src/places/picker-words.ts';
import { addressOf } from '../../../../src/shell/places.ts';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/prinos/interviu';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('interview'))('title'));
}

/** The same page for every recording. Which one it is, the address says behind its "#". */
export default function Page() {
  const t = useTranslations('interview');
  const tell = useTranslations('tell');
  const profile = useTranslations('profile');
  const language = useLocale();
  const texts = ofRecordings(language);
  const list = (words: React.ReactNode) => <a href={addressOf('/prinos', language)}>{words}</a>;
  const consents = {
    ...{ recording: textToAsk('recording', language), named: textToAsk('named', language) },
    ...{ remembered: textToAsk('remembered', language), lent: textToAsk('lent', language) },
  };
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
        <Recording
          paths={{
            ...{ open: openOwnItem.path, keep: keepDraft.path, send: sendItem.path },
            ...{ interview: keepInterview.path, agree: agreeToRecording.path, give: addGiver.path },
            ...{ written: openTranscript.path, program: askToHear.path },
            ...{ takeBack: takeItemBack.path, remove: removeItem.path },
            ...{ removeFile: removeFile.path, search: searchPlaces.path, view: showFile.path },
          }}
          home={addressOf('/', language)}
          texts={texts}
          guide={<Guide consents={consents} questions={texts.questions} />}
          toChoose={t.rich('choose', { list })}
          whenSent={t.rich('sent.about', { list })}
          words={{ ...pickerWords(language), label: texts.where.near, hint: texts.where.nearHint }}
          consents={{ ...consents, page: addressOf('/ottegli-saglasie', language) }}
          missing={{
            loading: tell('loading'),
            notLoaded: tell('notLoaded'),
            again: profile('again'),
            notYou: tell('notYou'),
            signIn: profile('signIn'),
          }}
          language={language}
        />
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
