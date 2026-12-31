import type { PartOfWhole, PastOfSettlement, SettlementInCatalogue } from '@rodnapamet/core/places';
import type { Neighbour } from '@rodnapamet/domain';
import {
  Invitation,
  Lead,
  Parchment,
  PhotoSection,
  RibbonLink,
  Rows,
  Slip,
  Stripe,
} from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import Image from 'next/image';
import type { ReactNode } from 'react';
import type { Locale } from '../i18n/routing.ts';
import { MEDIA } from '../media.ts';
import { addressesFor, addressOf } from '../shell/places.ts';
import { Shell } from '../shell/Shell.tsx';
import { municipalityPage, settlementPage, type Whole, wholePage } from '../shell/site-map.ts';
import { History } from './History.tsx';
import { MapOfWhole } from './MapOfWhole.tsx';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };
import { nameIn, nameOfWhole, type Texts } from './names.ts';
import css from './SettlementPage.module.css';

interface Shown {
  readonly settlement: SettlementInCatalogue;
  readonly whole: Whole;
  readonly municipality: PartOfWhole;
}

const KINDS = { bg: bg.kinds, en: en.kinds };

/** The words of "Село в община Трявна, област Габрово". */
function whereabouts(t: Texts, locale: Locale, { settlement, whole, municipality }: Shown) {
  const { kind, status } = settlement;
  return {
    kind: KINDS[locale][status === 'existing' ? kind : 'former'],
    country: municipality.country,
    name: nameIn(locale, municipality),
    belongs: whole.kind,
    whole: nameOfWhole(t, whole),
  };
}

export async function describeSettlement(shown: Shown): Promise<Metadata> {
  const [t, locale] = [await getTranslations(), await getLocale()];
  const { settlement } = shown;
  const words = { home: (name: string) => name, all: (name: string) => name };
  const where = t.markup('settlement.where', { ...whereabouts(t, locale, shown), ...words });
  return {
    // There are more than ten villages called Белица, so the name alone would not do.
    title: `${nameIn(locale, settlement)}, ${where.charAt(0).toLowerCase()}${where.slice(1)}`,
    alternates: addressesFor(settlementPage(settlement), locale),
  };
}

/** The page of a village or a town: its archive, its names, and what lies around it. */
export function SettlementPage({
  names,
  history,
  stewards,
  neighbours,
  ...shown
}: Shown &
  PastOfSettlement & {
    /** Those who look after the archive now: the names that they chose for this page, or null. */
    readonly stewards: readonly (string | null)[];
    readonly neighbours: readonly Neighbour<SettlementInCatalogue>[];
  }) {
  const t = useTranslations();
  const locale = useLocale();
  const { settlement, whole, municipality } = shown;
  const { id, kind, status, latitude, longitude } = settlement;
  const name = nameIn(locale, settlement);
  const at = latitude === null || longitude === null ? undefined : { latitude, longitude };
  const had = names.some((each) => each.kind === 'former') ? 'aboutNamed' : 'about';
  const linkTo = (address: string) => (words: ReactNode) => <a href={address}>{words}</a>;
  const contact = addressOf('/pishi-ni', locale);
  const named = stewards.filter((steward) => steward !== null);

  return (
    <Shell here={settlementPage(settlement)}>
      <PhotoSection
        backdrop={
          <Image
            src={MEDIA.forest}
            alt=""
            fill
            sizes="100vw"
            quality={55}
            loading="eager"
            fetchPriority="high"
          />
        }
      />
      <Stripe tone="red" level={1}>
        {name}
      </Stripe>
      <Parchment>
        <Slip
          label={t('settlement.parts')}
          links={[
            { href: '#archive', text: t('settlement.archive') },
            { href: '#history', text: t('settlement.history') },
            { href: '#around', text: t('settlement.around') },
          ]}
        />
        <Lead strong>
          {t.rich('settlement.where', {
            ...whereabouts(t, locale, shown),
            home: linkTo(addressOf(municipalityPage({ whole, slug: municipality.slug }), locale)),
            all: linkTo(addressOf(wholePage(whole), locale)),
          })}
        </Lead>
        {municipality.country !== 'BG' && <Lead>{t(`land.today.${municipality.country}`)}</Lead>}
        {status === 'existing' ? (
          history === null && <Lead>{t(`settlement.${had}`, { kind })}</Lead>
        ) : (
          <Lead>{t('settlement.gone')}</Lead>
        )}
        <p className={css['steward']}>
          {t.rich(
            named.length > 0
              ? 'settlement.steward.named'
              : stewards.length > 0
                ? 'settlement.steward.unnamed'
                : 'settlement.steward.none',
            {
              count: named.length,
              names: new Intl.ListFormat(locale).format(named),
              ask: linkTo(`${addressOf('/pazitel', locale)}#${id}`),
            },
          )}
        </p>
      </Parchment>

      <Stripe tone="green" id="archive">
        {t('settlement.archive')}
      </Stripe>
      <Parchment>
        <Invitation
          title={t('settlement.archiveEmpty.title')}
          action={
            <RibbonLink href={`${addressOf('/prinos', locale)}#${id}`}>
              {t('settlement.archiveEmpty.action')}
            </RibbonLink>
          }
        >
          {t.rich('settlement.archiveEmpty.text', { write: linkTo(contact) })}
        </Invitation>
      </Parchment>

      <Stripe tone="green" id="history">
        {t('settlement.history')}
      </Stripe>
      <Parchment>
        <History settlement={settlement} names={names} history={history} />
      </Parchment>

      <Stripe tone="green" id="around">
        {t('settlement.around')}
      </Stripe>
      <Parchment>
        <MapOfWhole
          view={{ whole, municipality: municipality.slug, settlement: at && id }}
          title={name}
          at={at}
        />
        {neighbours.length > 0 && (
          <Rows
            label={t('settlement.nearest')}
            rows={neighbours.map(({ place, kilometres }) => ({
              href: addressOf(settlementPage(place), locale),
              name: nameIn(locale, place),
              about: t('settlement.distance', { kilometres: Math.round(kilometres) }),
            }))}
          />
        )}
      </Parchment>
    </Shell>
  );
}
