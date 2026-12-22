import { finishSignIn } from '@rodnapamet/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import type { SecondStepProps } from './SecondStep.tsx';

/** What every way in needs for members who show two things, with all the words. */
export function useSecondStep(): SecondStepProps {
  const t = useTranslations('account');
  const profile = addressOf('/moyat-profil', useLocale());
  const failed = t('failed', { email: OUR_EMAIL });
  return {
    to: finishSignIn.path,
    next: profile,
    texts: {
      title: t('secondStep.title'),
      app: {
        how: t('secondStep.app.how'),
        code: t('secondStep.app.code'),
        other: t('secondStep.app.other'),
      },
      paper: {
        how: t('secondStep.paper.how', { email: OUR_EMAIL }),
        code: t('secondStep.paper.code'),
        other: t('secondStep.paper.other'),
      },
      wrong: t('wrong.code'),
      submit: t('submit'),
      sending: t('sending'),
      done: t.rich('signIn.done', { profile: (text) => <a href={profile}>{text}</a> }),
      again: t('secondStep.again'),
      refused: {
        notYou: failed,
        gone: t('secondStep.gone'),
        taken: failed,
        tooMany: t('secondStep.tooMany'),
        failed,
      },
    },
  };
}
