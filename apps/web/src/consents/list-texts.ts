import { useLocale, useTranslations } from 'next-intl';
import { addressOf } from '../shell/places.ts';
import { itemPage } from '../shell/site-map.ts';
import type { ListWords } from './ConsentList.tsx';

/** The words of every list of consents, and where it leads. */
export function useListWords(): ListWords {
  const t = useTranslations('consents.list');
  const ways = useTranslations('ways');
  const profile = useTranslations('profile');
  const texts = {
    none: t('none'),
    about: t('about'),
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
  return { texts, itemPage: `${addressOf(itemPage(''), useLocale())}/{id}` };
}
