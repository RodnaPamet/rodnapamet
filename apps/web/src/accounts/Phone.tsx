import { ACCOUNT_LIMITS, askForCode, signInWithCode } from '@rodnapamet/contracts';
import { CODE_MINUTES } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { PhoneForm } from './PhoneForm.tsx';

/** The way in with a telephone, with its words and a way out for whoever can not use it. */
export function Phone({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('account');
  const locale = useLocale();
  const profile = addressOf('/moyat-profil', locale);
  const to = (href: string) =>
    function link(text: ReactNode) {
      return <a href={href}>{text}</a>;
    };
  const failed = t('failed', { email: OUR_EMAIL });

  return (
    <>
      <noscript>
        <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <PhoneForm
        to={{ ask: askForCode.path, enter: signInWithCode.path }}
        language={locale}
        longest={ACCOUNT_LIMITS.phone}
        next={profile}
        texts={{
          title: t('phone.title'),
          phone: t('phone.number'),
          phoneHint: t('phone.numberHint'),
          code: t('phone.code'),
          sentTo: t('phone.sentTo', { minutes: CODE_MINUTES }),
          newCode: t('phone.newCode'),
          sentAgain: t('phone.sentAgain'),
          otherNumber: t('phone.otherNumber'),
          submit: t('submit'),
          sending: t('sending'),
          done: t.rich('signIn.done', { profile: to(profile) }),
          refused: {
            notYou: failed,
            gone: t('phone.gone'),
            tooMany: t('phone.tooMany', { email: OUR_EMAIL }),
            failed,
          },
          wrong: { phone: t('wrong.phone'), code: t('wrong.code') },
        }}
      >
        {children}
        <p>{t.rich('phone.haveEmail', { door: to(`${addressOf('/', locale)}#Login`) })}</p>
      </PhoneForm>
    </>
  );
}
