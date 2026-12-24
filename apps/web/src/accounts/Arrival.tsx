import { signInWithMailedCode, signInWithProvider } from '@rodnapamet/contracts';
import { CODE_MINUTES, TAKE_BACK_DAYS } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { ArrivalForm } from './ArrivalForm.tsx';
import { useSecondStep } from './use-second-step.tsx';

/** The end of a visit to Google or Apple with its words, and other ways in if it went wrong. */
export function Arrival() {
  const t = useTranslations('account');
  const locale = useLocale();
  const profile = addressOf('/moyat-profil', locale);
  const to = (href: string) =>
    function link(text: ReactNode) {
      return <a href={href}>{text}</a>;
    };
  const door = `${addressOf('/', locale)}#Login`;
  const failed = t('failed', { email: OUR_EMAIL });

  return (
    <>
      <noscript>
        <Alert>{t('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <ArrivalForm
        to={{ arrive: signInWithProvider.path, enter: signInWithMailedCode.path }}
        next={profile}
        door={door}
        secondStep={useSecondStep()}
        texts={{
          title: t('arrival.title'),
          how: t('arrival.how'),
          code: t('arrival.code'),
          sentTo: t('phone.sentTo', { minutes: CODE_MINUTES }),
          submit: t('submit'),
          sending: t('sending'),
          done: t.rich('signIn.done', { profile: to(profile) }),
          refused: {
            notYou: failed,
            gone: t.rich('arrival.gone', { door: to(door) }),
            taken: t.rich('taken', {
              days: TAKE_BACK_DAYS,
              forgotten: to(addressOf('/zabravena-tayna-duma', locale)),
            }),
            tooMany: t('tooMany'),
            failed,
          },
          wrong: t('wrong.code'),
        }}
      />
    </>
  );
}
