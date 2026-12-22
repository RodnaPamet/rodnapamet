import {
  ACCOUNT_LIMITS,
  askForContactCode,
  changeContact,
  getAccount,
  removeContact,
  signOut,
  type ContactKind,
} from '@rodnapamet/contracts';
import { CODE_MINUTES, FRESH_MINUTES, TAKE_BACK_DAYS } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { useAccountForm } from './Account.tsx';
import type { CodeForm } from './CodeForm.tsx';
import { WaysInList } from './WaysInList.tsx';

/** With what a member signs in, with all the words for changing it. */
export function WaysIn({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('ways');
  const account = useTranslations('account');
  const shared = useTranslations('profile');
  const locale = useLocale();
  const password = useAccountForm('change');
  const home = addressOf('/', locale);

  /** The words that differ between a letter and a text message. */
  const said = {
    email: {
      contact: account('email'),
      code: account('arrival.code'),
      otherContact: account('otherAddress'),
      wrong: { contact: account('wrong.email'), egn: account('wrong.egn') },
    },
    phone: {
      contact: account('phone.number'),
      contactHint: account('phone.numberHint'),
      code: account('phone.code'),
      otherContact: account('phone.otherNumber'),
      wrong: { contact: account('wrong.phone') },
    },
  };
  const codeForm = (
    kind: ContactKind,
  ): Omit<ComponentProps<typeof CodeForm>, 'children' | 'onEnd'> => {
    const failed = account('failed', { email: OUR_EMAIL });
    return {
      kind,
      to: {
        ask: askForContactCode.path,
        enter: { method: changeContact.method, path: changeContact.path },
      },
      wish: { kind },
      longest: ACCOUNT_LIMITS[kind],
      texts: {
        ...said[kind],
        title: t(`${kind}.title`),
        sentTo: account('phone.sentTo', { minutes: CODE_MINUTES }),
        newCode: account('phone.newCode'),
        sentAgain: account('phone.sentAgain'),
        submit: account('submit'),
        sending: account('sending'),
        done: t(`${kind}.done`),
        refused: {
          notYou: failed,
          gone: account('phone.gone'),
          taken: t(`${kind}.taken`, { email: OUR_EMAIL }),
          tooMany: account('phone.tooMany', { email: OUR_EMAIL }),
          failed,
        },
        wrong: { ...said[kind].wrong, code: account('wrong.code') },
      },
    };
  };
  const notes = (kind: ContactKind) => ({
    how: t(`${kind}.how`),
    old: t(`${kind}.old`, { days: TAKE_BACK_DAYS }),
    done: t(`${kind}.done`),
    removeTitle: t(`${kind}.removeTitle`),
    removeHow: t(`${kind}.removeHow`),
    removed: t(`${kind}.removed`),
  });

  return (
    <>
      <noscript>
        <Alert>{shared('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <WaysInList
        paths={{ account: getAccount.path, remove: removeContact.path, session: signOut.path }}
        doors={{ home, email: `${home}#Login`, phone: addressOf('/vhod-s-telefon', locale) }}
        labels={{
          email: said.email.contact,
          phone: said.phone.contact,
          password: account('passwordLabel'),
        }}
        forms={{ email: codeForm('email'), phone: codeForm('phone'), password }}
        notes={{
          email: notes('email'),
          phone: notes('phone'),
          password: { how: account('change.how'), done: account('change.done') },
        }}
        texts={{
          loading: t('loading'),
          notLoaded: t('notLoaded'),
          again: shared('devices.again'),
          notYou: shared('devices.notYou'),
          signIn: shared('devices.signIn'),
          none: t('none'),
          chosen: t('chosen'),
          needsEmail: t('needsEmail'),
          change: t('change'),
          add: t('add'),
          remove: t('remove'),
          close: t('close'),
          signInAgain: t('signInAgain'),
          signInAgainHow: t('signInAgainHow', { minutes: FRESH_MINUTES }),
          failed: shared('devices.failed'),
        }}
      >
        {children}
      </WaysInList>
    </>
  );
}
