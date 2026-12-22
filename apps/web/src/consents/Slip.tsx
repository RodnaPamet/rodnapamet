import { openSlip, takeBackWithSlip } from '@rodnapamet/contracts';
import { Alert, Lead } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { useListTexts } from './list-texts.ts';
import { SlipForm } from './SlipForm.tsx';

/** For people without an account: what they have agreed to, and the way back from it. */
export function Slip({ children }: { readonly children: ReactNode }) {
  const t = useTranslations('consents.slip');
  const account = useTranslations('account');
  return (
    <>
      <noscript>
        <Alert>{account('noScript', { email: OUR_EMAIL })}</Alert>
      </noscript>
      <SlipForm
        paths={{ open: openSlip.path, takeBack: takeBackWithSlip.path }}
        language={useLocale()}
        texts={{
          title: t('title'),
          code: t('code'),
          codeHint: t('codeHint'),
          open: t('open'),
          opening: t('opening'),
          other: t('other'),
          wrong: t('wrong'),
          unknown: t('unknown'),
          tooMany: account('tooMany'),
          failed: account('failed', { email: OUR_EMAIL }),
        }}
        list={useListTexts()}
        found={<Lead>{t('found')}</Lead>}
      >
        {children}
      </SlipForm>
    </>
  );
}
