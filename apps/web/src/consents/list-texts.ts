import { useTranslations } from 'next-intl';
import type { ConsentText } from './ConsentList.tsx';

/** The words of every list of consents. */
export function useListTexts(): Readonly<Record<ConsentText, string>> {
  const t = useTranslations('consents.list');
  const ways = useTranslations('ways');
  const profile = useTranslations('profile');
  return {
    none: t('none'),
    tap: t('tap'),
    spoken: t('spoken'),
    signed: t('signed'),
    takeBack: t('takeBack'),
    sureTitle: t('sureTitle'),
    sureHow: t('sureHow'),
    taken: t('taken'),
    close: ways('close'),
    failed: profile('failed'),
  };
}
