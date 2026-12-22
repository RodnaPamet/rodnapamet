import { ACCOUNT_LIMITS, askForCode, signInWithCode } from '@rodnapamet/contracts';
import { CODE_MINUTES, TAKE_BACK_DAYS } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { ByPasskey } from './ByPasskey.tsx';
import { CodeForm } from './CodeForm.tsx';
import { useSecondStep } from './use-second-step.tsx';

/** The way in with a telephone, with its words and a way out for whoever can not use it. */
export function Phone({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('account');
  const locale = useLocale();
  const profile = addressOf('/moyat-profil', locale);
  const to = (href: string) =>
    function link(text: ReactNode) {
      return <a href={href}>{text}</a>;
    };
  const door = to(`${addressOf('/', locale)}#Login`);
  const failed = t('failed', { email: OUR_EMAIL });

  return (
    <>
      <noscript>
        <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <CodeForm
        kind="phone"
        to={{ ask: askForCode.path, enter: { method: 'POST', path: signInWithCode.path } }}
        wish={{ language: locale }}
        longest={ACCOUNT_LIMITS.phone}
        next={profile}
        secondStep={useSecondStep()}
        texts={{
          title: t('phone.title'),
          contact: t('phone.number'),
          contactHint: t('phone.numberHint'),
          code: t('phone.code'),
          sentTo: t('phone.sentTo', { minutes: CODE_MINUTES }),
          newCode: t('phone.newCode'),
          sentAgain: t('phone.sentAgain'),
          otherContact: t('phone.otherNumber'),
          submit: t('submit'),
          sending: t('sending'),
          done: t.rich('signIn.done', { profile: to(profile) }),
          refused: {
            notYou: t.rich('phone.useEmail', { door, email: OUR_EMAIL }),
            gone: t('phone.gone'),
            taken: t('phone.taken', { days: TAKE_BACK_DAYS, email: OUR_EMAIL }),
            tooMany: t('phone.tooMany', { email: OUR_EMAIL }),
            failed,
          },
          wrong: { contact: t('wrong.phone'), code: t('wrong.code') },
          whose: {
            question: t('phone.whose'),
            mine: t('phone.mine'),
            other: t('phone.notMine'),
            stuck: t('phone.stuck', { email: OUR_EMAIL }),
            name: t('phone.name'),
            otherName: t('phone.otherName', { email: OUR_EMAIL }),
          },
        }}
      >
        {children}
        <p>{t.rich('phone.haveEmail', { door })}</p>
      </CodeForm>
      <ByPasskey />
    </>
  );
}
