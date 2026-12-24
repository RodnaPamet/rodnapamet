import {
  ACCOUNT_LIMITS,
  askForNewPassword,
  askForNews,
  changePassword,
  confirmSignUp,
  joinNews,
  objectToRecovery,
  setNewPassword,
  signIn,
  signUp,
} from '@rodnapamet/contracts';
import { RECOVERY_DAYS, TAKE_BACK_DAYS } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ComponentProps, ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { WAYS, type AccountWay, type Way } from './account-ways.ts';
import { AccountForm } from './AccountForm.tsx';
import { ByPasskey } from './ByPasskey.tsx';
import { useSecondStep } from './use-second-step.tsx';

const PATHS = {
  signIn: signIn.path,
  signUp: signUp.path,
  confirm: confirmSignUp.path,
  forgotten: askForNewPassword.path,
  newPassword: setNewPassword.path,
  stop: objectToRecovery.path,
  news: askForNews.path,
  confirmNews: joinNews.path,
  change: changePassword.path,
} as const satisfies Record<AccountWay, string>;

/** They ask for nothing but one press, so their button says what it does. */
const hasOwnButton = (way: AccountWay) => way === 'stop' || way === 'confirmNews';

const linkIsGone = (way: AccountWay) =>
  way === 'confirm' || way === 'newPassword' || way === 'confirmNews';

/** What the form for one of the ways needs, with all its words. */
export function useAccountForm(
  way: AccountWay,
): Omit<ComponentProps<typeof AccountForm>, 'children' | 'onEnd' | 'also'> {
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
    news: to(`${home}#App`),
    forgotten: to(addressOf('/zabravena-tayna-duma', locale)),
    profile: to(profile),
  };
  const failed = t('failed', { email: OUR_EMAIL });

  const { fields, sendsLetter, needsLink }: Way = WAYS[way];
  const isNew = fields.includes('repeat');
  const secondStep = useSecondStep();

  return {
    way,
    to: PATHS[way],
    language: locale,
    limits: ACCOUNT_LIMITS,
    next: profile,
    ...(way === 'signIn' && { secondStep }),
    texts: {
      title: t(`${way}.title`),
      fields: {
        ...(fields.includes('email') && {
          email: { label: t('email'), wrong: t('wrong.email'), egn: t('wrong.egn') },
        }),
        ...(fields.includes('password') && {
          password: {
            label: t('passwordLabel'),
            ...(isNew && { hint: t('passwordHint', { min: ACCOUNT_LIMITS.password.min }) }),
            wrong: way === 'confirm' ? t('wrong.notChosen') : t('wrong.easy'),
          },
        }),
        ...(isNew && { repeat: { label: t('repeat'), wrong: t('wrong.repeat') } }),
      },
      submit: hasOwnButton(way) ? t(`${way}.submit`) : t('submit'),
      sending: t('sending'),
      done: t.rich(`${way}.done`, { ...links, days: RECOVERY_DAYS }),
      ...(sendsLetter && { sentTo: t('sentTo'), otherAddress: t('otherAddress') }),
      ...(needsLink && { noLink: t('noLink') }),
      refused: {
        notYou: way === 'signIn' ? t.rich('notYou', links) : failed,
        gone: linkIsGone(way) ? t.rich(`${way}.gone`, links) : failed,
        taken: way === 'confirm' ? t.rich('taken', { ...links, days: TAKE_BACK_DAYS }) : failed,
        tooMany: t('tooMany'),
        failed,
        ...(way === 'stop' && {
          gone: t('stop.gone', { email: OUR_EMAIL }),
          taken: t('stop.taken'),
        }),
      },
    },
  };
}

/** One of the forms for accounts with its words, and a way out for whoever can not use it. */
export function Account({
  way,
  also,
  children,
}: {
  readonly way: AccountWay;
  readonly also?: ComponentProps<typeof AccountForm>['also'];
  /** What the form is for, if its title does not say it. */
  readonly children?: ReactNode;
}) {
  const t = useTranslations('account');
  return (
    <>
      <noscript>
        <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <AccountForm {...useAccountForm(way)} also={also}>
        {children}
      </AccountForm>
      {way === 'signIn' && <ByPasskey />}
    </>
  );
}
