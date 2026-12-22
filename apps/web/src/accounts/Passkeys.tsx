import {
  addPasskey,
  beginPasskey,
  getAccount,
  removePasskey,
  signOut,
} from '@rodnapamet/contracts';
import { FRESH_MINUTES, MOST_PASSKEYS } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { PasskeyList } from './PasskeyList.tsx';

/** The devices that let a member in by themselves, with all the words for changing that. */
export function Passkeys({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('passkeys');
  const account = useTranslations('account');
  const profile = useTranslations('profile');
  const ways = useTranslations('ways');
  const locale = useLocale();
  const home = addressOf('/', locale);

  return (
    <>
      <noscript>
        <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <PasskeyList
        paths={{
          account: getAccount.path,
          session: signOut.path,
          begin: beginPasskey.path,
          all: addPasskey.path,
          one: removePasskey.path,
        }}
        doors={{ home, email: `${home}#Login`, phone: addressOf('/vhod-s-telefon', locale) }}
        language={locale}
        texts={{
          loading: t('loading'),
          notLoaded: t('notLoaded'),
          again: profile('devices.again'),
          notYou: profile('devices.notYou'),
          signIn: profile('devices.signIn'),
          none: t('none'),
          unknown: profile('devices.unknown'),
          since: t('since'),
          lastUsed: t('lastUsed'),
          add: t('add'),
          adding: account('sending'),
          added: t('added'),
          cannot: t('cannot'),
          stopped: t('stopped'),
          has: t('has'),
          many: t('many', { most: MOST_PASSKEYS }),
          tooMany: account('tooMany'),
          failed: profile('devices.failed'),
          remove: ways('remove'),
          removeTitle: t('removeTitle'),
          removeHow: t('removeHow'),
          removed: t('removed'),
          close: ways('close'),
          signInAgain: ways('signInAgain'),
          signInAgainHow: ways('signInAgainHow', { minutes: FRESH_MINUTES }),
        }}
      >
        {children}
      </PasskeyList>
    </>
  );
}
