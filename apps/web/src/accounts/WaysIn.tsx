import {
  ACCOUNT_LIMITS,
  addAuthenticator,
  askForContactCode,
  changeContact,
  getAccount,
  removeContact,
  renewRecoveryCodes,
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
      wrong: { contact: t('phone.wrong') },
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
    remove: {
      title: t(`${kind}.removeTitle`),
      how: t(`${kind}.removeHow`),
      button: t('remove'),
      done: t(`${kind}.removed`),
    },
  });
  const step = (does: 'turnOff' | 'renew') => ({
    title: t(`secondStep.${does}.title`),
    how: t(`secondStep.${does}.how`),
    button: t(`secondStep.${does}.button`),
  });

  return (
    <>
      <noscript>
        <Alert>{shared('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <WaysInList
        paths={{
          account: getAccount.path,
          remove: removeContact.path,
          session: signOut.path,
          app: addAuthenticator.path,
          codes: renewRecoveryCodes.path,
        }}
        doors={{ home, email: `${home}#Login`, phone: addressOf('/vhod-s-telefon', locale) }}
        passkeys={addressOf('/moyat-profil/klyuchove', locale)}
        language={locale}
        labels={{
          email: said.email.contact,
          phone: said.phone.contact,
          password: account('passwordLabel'),
          secondStep: account('secondStep.title'),
          passkeys: t('passkeys'),
        }}
        forms={{ email: codeForm('email'), phone: codeForm('phone'), password }}
        notes={{
          email: notes('email'),
          phone: notes('phone'),
          password: { how: account('change.how'), done: account('change.done') },
          secondStep: {
            turnOff: { ...step('turnOff'), done: t('secondStep.turnOff.done') },
            renew: step('renew'),
            turnOn: {
              title: t('secondStep.turnOn.title'),
              button: t('secondStep.turnOn.button'),
              texts: {
                how: t('secondStep.turnOn.how'),
                devices: account('change.how'),
                begin: account('submit'),
                scan: t('secondStep.turnOn.scan'),
                picture: t('secondStep.turnOn.picture'),
                here: t('secondStep.turnOn.here'),
                key: t('secondStep.turnOn.key'),
                code: account('secondStep.app.code'),
                wrong: account('wrong.code'),
                turnOn: t('secondStep.turnOn.button'),
                sending: account('sending'),
                gone: t('secondStep.turnOn.gone'),
                failed: shared('devices.failed'),
              },
            },
            codes: {
              title: t('secondStep.codes.title'),
              how: t('secondStep.codes.how'),
              print: t('secondStep.codes.print'),
            },
          },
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
          off: t('secondStep.off'),
          onSince: t('secondStep.onSince'),
          codesLeft: t('secondStep.codesLeft'),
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
