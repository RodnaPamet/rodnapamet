import {
  Alert,
  FormColumn,
  Lead,
  Parchment,
  PhotoSection,
  RibbonButton,
  Stripe,
  TextField,
} from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Letters } from '../../../src/shell/Letters.tsx';
import { addressesFor } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/zabravena-tayna-duma';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('reminder');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/** The form opens together with accounts, in step 3.1. */
export default function Page() {
  const t = useTranslations('reminder');
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Alert>{t('soon')}</Alert>
        <Lead>{t('how')}</Lead>
        <FormColumn disabled>
          <TextField label={t('email')} name="email" type="email" autoComplete="username" />
          <RibbonButton type="submit">{t('submit')}</RibbonButton>
        </FormColumn>
      </Parchment>
      <Stripe tone="green" />
      <PhotoSection backdrop={<Letters first />} />
      <Stripe tone="red" />
    </Shell>
  );
}
