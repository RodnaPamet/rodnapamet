import {
  ACCOUNT_LIMITS,
  askForNewPassword,
  confirmSignUp,
  setNewPassword,
  signIn,
  signUp,
} from '@rodnapamet/contracts';
import { Alert } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { AccountForm, type AccountWay } from './AccountForm.tsx';

const PATHS = {
  signIn: signIn.path,
  signUp: signUp.path,
  confirm: confirmSignUp.path,
  forgotten: askForNewPassword.path,
  newPassword: setNewPassword.path,
} as const satisfies Record<AccountWay, string>;

/** One of the forms for accounts with its words, and a way out for whoever can not use it. */
export function Account({
  way,
  children,
}: {
  readonly way: AccountWay;
  /** What the form is for, if its title does not say it. */
  readonly children?: ReactNode;
}) {
  const t = useTranslations('account');
  const locale = useLocale();
  const home = addressOf('/', locale);
  const profile = addressOf('/moyat-profil', locale);

  const to = (href: string) =>
    function link(text: ReactNode) {
      return <a href={href}>{text}</a>;
    };
  const links = {
    door: to(`${home}#Login`),
    register: to(`${home}#Register`),
    forgotten: to(addressOf('/zabravena-tayna-duma', locale)),
    profile: to(profile),
  };
  const failed = t('failed', { email: OUR_EMAIL });
  const isFromLetter = way === 'confirm' || way === 'newPassword';

  return (
    <>
      <noscript>
        <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <AccountForm
        way={way}
        to={PATHS[way]}
        language={locale}
        limits={ACCOUNT_LIMITS}
        next={profile}
        texts={{
          title: t(`${way}.title`),
          email: t('email'),
          password: t('passwordLabel'),
          passwordHint: t('passwordHint', { min: ACCOUNT_LIMITS.password.min }),
          repeat: t('repeat'),
          submit: t('submit'),
          sending: t('sending'),
          sentTo: t('sentTo'),
          otherAddress: t('otherAddress'),
          done: t.rich(`${way}.done`, links),
          ...(isFromLetter && { noLink: t('noLink') }),
          refused: {
            notYou: t.rich('notYou', links),
            gone: isFromLetter ? t.rich(`${way}.gone`, links) : failed,
            tooMany: t('tooMany'),
            failed,
          },
          wrong: {
            email: t('wrong.email'),
            egn: t('wrong.egn'),
            password: way === 'confirm' ? t('wrong.notChosen') : t('wrong.easy'),
            repeat: t('wrong.repeat'),
          },
        }}
      >
        {children}
      </AccountForm>
    </>
  );
}
