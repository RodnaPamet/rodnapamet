import {
  addGiver,
  agreeToPicture,
  keepDraft,
  orderFiles,
  openOwnItem,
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
import { Tell } from '../../../../src/contribute/Tell.tsx';
import { MESSAGES } from '../../../../src/i18n/messages.ts';
import { pickerWords } from '../../../../src/places/picker-words.ts';
import { addressOf } from '../../../../src/shell/places.ts';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/prinos/zapis';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('tell'))('title'));
}

/** The same page for every item. Which one it is, the address says behind its "#". */
export default function Page() {
  const t = useTranslations('tell');
  const profile = useTranslations('profile');
  const language = useLocale();
  const { what, when, where, who, whom, rights, living, send, sent, dates, pictures } =
    MESSAGES[language].tell;
  const list = (words: React.ReactNode) => <a href={addressOf('/prinos', language)}>{words}</a>;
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
        <Tell
          paths={{
            ...{ open: openOwnItem.path, keep: keepDraft.path, send: sendItem.path },
            order: orderFiles.path,
            ...{ agree: agreeToPicture.path, give: addGiver.path },
            ...{ takeBack: takeItemBack.path, remove: removeItem.path },
            ...{ removeFile: removeFile.path, search: searchPlaces.path, view: showFile.path },
          }}
          home={addressOf('/', language)}
          texts={{
            ...{ what, when, where, who, whom, rights, living, send, sent, dates, pictures },
            ...{ step: MESSAGES[language].tell.step, photo: t('photo') },
            ...{ next: t('next'), back: t('back'), saving: t('saving'), failed: t('failed') },
            ...{ tooMany: t('tooMany'), moved: t('moved') },
          }}
          toChoose={t.rich('choose', { list })}
          whenSent={t.rich('sent.about', { list })}
          words={{ ...pickerWords(language), label: where.near, hint: where.nearHint }}
          consents={{
            photo: textToAsk('photo', language),
            lent: textToAsk('lent', language),
            page: addressOf('/ottegli-saglasie', language),
          }}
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
