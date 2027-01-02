import { searchArchive } from '@rodnapamet/contracts';
import { Cards, Invitation, Lead, RibbonLink } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, type ReactNode } from 'react';
import { ItemCard } from '../archive/ItemCard.tsx';
import { RESULTS } from '../archive/results.ts';
import { sayDate } from '../contribute/say-date.ts';
import { MESSAGES } from '../i18n/messages.ts';
import type { ArchiveOfSettlement, ItemOfSettlement } from '../server/search.ts';
import { addressOf } from '../shell/places.ts';

/** What the archive has from a settlement, in the order of time. An empty one asks for its first photograph. */
export function Archive({
  settlement,
  archive: { count, decades },
}: {
  /** Its number. */
  readonly settlement: string;
  readonly archive: ArchiveOfSettlement;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const toAdd = (
    <RibbonLink href={`${addressOf('/prinos', locale)}#${settlement}`}>
      {t('settlement.archiveEmpty.action')}
    </RibbonLink>
  );
  if (count === 0) {
    const write = (words: ReactNode) => <a href={addressOf('/pishi-ni', locale)}>{words}</a>;
    return (
      <Invitation title={t('settlement.archiveEmpty.title')} action={toAdd}>
        {t.rich('settlement.archiveEmpty.text', { write })}
      </Invitation>
    );
  }

  const { dates } = MESSAGES[locale].tell;
  const whole = addressOf('/arhiv', locale);
  const addresses = { item: whole, items: searchArchive.path };
  const toSearch = (years: Readonly<Record<string, string>> = {}) =>
    `${whole}?${new URLSearchParams({ place: settlement, ...years }).toString()}#${RESULTS}`;
  const cards = (items: readonly ItemOfSettlement[], label: string) => (
    <Cards label={label}>
      {items.map((item) => (
        <ItemCard key={item.id} {...{ item, addresses }} kind={t(`item.kinds.${item.kind}`)}>
          {item.date ? sayDate(item.date.edtf, dates, locale) : item.dated}
        </ItemCard>
      ))}
    </Cards>
  );
  const isPart = decades.some(({ isMore }) => isMore);

  return (
    <>
      <Lead>{t('settlement.archiveHolds', { count })}</Lead>
      {isPart
        ? decades.map(({ decade, items, isMore }) => {
            const time =
              decade === null
                ? t('settlement.archiveUndated')
                : sayDate(`${String(decade / 10)}X`, dates, locale);
            return (
              <Fragment key={decade}>
                <h3>{asTitle(time)}</h3>
                {cards(items, time)}
                {decade !== null && isMore && (
                  <p>
                    <a href={toSearch({ from: String(decade), to: String(decade + 9) })}>
                      {t('settlement.archiveMore', { time })}
                    </a>
                  </p>
                )}
              </Fragment>
            );
          })
        : cards(
            decades.flatMap(({ items }) => items),
            t('settlement.archive'),
          )}
      {isPart && (
        <p>
          <a href={toSearch()}>{t('settlement.archiveAll')}</a>
        </p>
      )}
      <p>{toAdd}</p>
    </>
  );
}

const asTitle = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
