import type { PublicItem } from '@rodnapamet/core/archive';
import { WRITTEN } from '@rodnapamet/domain';
import { useLocale, useTranslations } from 'next-intl';
import { MESSAGES } from '../i18n/messages.ts';
import { addressOf } from '../shell/places.ts';
import { FindWordsLater, PicturesLater } from './later.tsx';

/** What there is to see of a photograph, a book or a map. */
export function Pictured({ id, item }: { readonly id: string; readonly item: PublicItem }) {
  const t = useTranslations();
  const locale = useLocale();
  const { kind, title, pictures } = item;
  const words = MESSAGES[locale].item;
  const isBook = WRITTEN.includes(kind);
  const count = pictures.reduce((sum, { pages }) => sum + pages, 0);
  const hasPages = isBook && count > 1;
  const language = item.language ?? undefined;
  return (
    <>
      <PicturesLater
        address={`/api/v1/archive/items/${id}`}
        {...{ title, isBook, language, pictures }}
        toCorrect={`${addressOf('/popravka/tekst', locale)}#${id}`}
        words={words.reader}
        share={words.share}
      />
      <p>
        {t(`item.hint.${kind}`)}
        {hasPages && ` ${t('item.pages', { count })}`}
      </p>
      {hasPages && (
        <FindWordsLater
          address={`/api/v1/archive/items/${id}`}
          language={language}
          words={words.find}
          again={words.reader.again}
        />
      )}
    </>
  );
}
