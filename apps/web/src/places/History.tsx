import type { PastOfSettlement, SettlementInCatalogue } from '@rodnapamet/core/places';
import { namesThroughTime, type NamesOfTime, toLatin } from '@rodnapamet/domain';
import { Invitation, Lead, RibbonLink, Table } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { Locale } from '../i18n/routing.ts';
import { addressOf } from '../shell/places.ts';
import type { Texts } from './names.ts';
import { SOURCES } from './sources.tsx';

/** What members have written about a place, what it was called, and where to add to it. */
export function History({
  settlement,
  names,
  history,
}: PastOfSettlement & { readonly settlement: SettlementInCatalogue }) {
  const t = useTranslations();
  const locale = useLocale();
  const times = namesThroughTime(names);
  const toCorrect = `${addressOf('/popravka', locale)}#${settlement.id}`;

  if (history === null && times.length < 2) {
    return (
      <Invitation
        title={t('settlement.historyEmpty.title')}
        action={<RibbonLink href={toCorrect}>{t('settlement.historyEmpty.action')}</RibbonLink>}
      >
        {t('settlement.historyEmpty.text')}
      </Invitation>
    );
  }
  return (
    <>
      {history !== null && (
        <>
          {history.text
            .split('\n')
            .filter((part) => part.trim() !== '')
            .map((part, index) => (
              <Lead key={index}>{part}</Lead>
            ))}
          <p>
            <small>{t('settlement.historySource', { source: history.source })}</small>
          </p>
        </>
      )}
      {times.length > 1 && (
        <>
          <Table
            caption={t('settlement.names')}
            head={[t('settlement.time'), t('settlement.name')]}
            rows={times.map((time) => [
              timeOf(t, time),
              time.names.map((each) => spelled(locale, settlement, time, each)).join(', '),
            ])}
          />
          <p>
            <small>{t.rich('settlement.sources', SOURCES)}</small>
          </p>
        </>
      )}
      <p>
        {t.rich('settlement.correct', {
          link: (words: ReactNode) => <a href={toCorrect}>{words}</a>,
        })}
      </p>
    </>
  );
}

/** "1880–1890", "Днес" or "На турски": the years where we know them, and the language if not ours. */
function timeOf(t: Texts, { kind, language, since, until }: NamesOfTime): string {
  const years =
    since === undefined && until === undefined
      ? kind !== 'foreign' && t(`settlement.times.${kind}`)
      : t('settlement.years', { first: `${since ?? 'none'}`, last: `${until ?? 'none'}` });
  const words = [years, language !== 'bg' && t(`settlement.languages.${language}`)];
  const text = words.filter((word) => word !== false).join(', ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** English readers get Bulgarian names in letters that they can read as well. */
function spelled(
  locale: Locale,
  { name, nameLatin }: SettlementInCatalogue,
  { language }: NamesOfTime,
  each: string,
): string {
  if (locale === 'bg' || language !== 'bg') return each;
  return `${each === name ? nameLatin : toLatin(each)} (${each})`;
}
