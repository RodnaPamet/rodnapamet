import {
  Card,
  Cards,
  Invitation,
  Lead,
  Parchment,
  PhotoSection,
  RegionMap,
  RibbonLink,
  Rows,
  Slip,
  Stripe,
  Table,
} from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import Image from 'next/image';
import { MEDIA } from '../media.ts';
import { addressOf } from '../shell/places.ts';
import { useRegionLinks } from '../shell/region-links.ts';
import css from './Patterns.module.css';
import { photo } from './photo.tsx';
import { Sample } from './Sample.tsx';
import { useTexts, type Texts } from './texts.ts';

/** Pictures of the things in the archive of the sample, in their order. */
const PICTURES = [MEDIA.house.src, undefined, MEDIA.tree, undefined, undefined, MEDIA.village];

/** In the middle of the Balkan, on the drawing of the map. */
const PLACE = [468, 306] as const;

/** The page of a village or town: its archive, its history, its crests and its neighbours. */
export function Village({
  here,
  village,
}: {
  readonly here: '/obraztsi/selo' | '/obraztsi/prazno-selo';
  readonly village: Texts['village'];
}) {
  const t = useTexts().villagePage;
  const map = useTranslations('map');
  const locale = useLocale();
  const { name, archive, history } = village;
  const item = addressOf('/obraztsi/arhiv', locale);
  const forms = `${addressOf('/obraztsi', locale)}#forms`;
  const isEmpty = archive.length === 0;

  return (
    <Sample here={here}>
      <PhotoSection
        backdrop={
          <Image
            src={isEmpty ? MEDIA.forest : MEDIA.village}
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
          label={t.partsLabel}
          links={[
            { href: '#archive', text: t.archive },
            { href: '#history', text: t.history },
            ...(isEmpty ? [] : [{ href: '#crests', text: t.crests }]),
            { href: '#around', text: t.around },
          ]}
        />
        <Lead strong>{village.kind}</Lead>
        <Lead>{village.about}</Lead>
        <p className={css['steward']}>{village.steward}</p>
      </Parchment>

      <Stripe tone="green" id="archive">
        {t.archive}
      </Stripe>
      <Parchment>
        {isEmpty ? (
          <Invitation
            title={t.archiveEmpty.title}
            action={<RibbonLink href={forms}>{t.archiveEmpty.action}</RibbonLink>}
          >
            {t.archiveEmpty.text}
          </Invitation>
        ) : (
          <>
            <Lead>{village.total}</Lead>
            <Cards label={t.archive}>
              {archive.map(({ kind, title, about }, index) => {
                const picture = PICTURES[index];
                return (
                  <Card
                    key={title}
                    href={item}
                    kind={kind}
                    title={title}
                    tone={index % 2 === 0 ? 'green' : 'red'}
                    {...(picture !== undefined && { picture: photo(picture) })}
                  >
                    {about}
                  </Card>
                );
              })}
            </Cards>
            <Lead>
              <a href="#archive">{t.everything}</a>
            </Lead>
          </>
        )}
      </Parchment>

      <Stripe tone="green" id="history">
        {t.history}
      </Stripe>
      <Parchment>
        {history.map((part) => (
          <Lead key={part}>{part}</Lead>
        ))}
        <Table caption={t.names.caption} head={t.names.head} rows={village.names} />
        <p>
          <small>{village.sources}</small>
        </p>
      </Parchment>

      {!isEmpty && (
        <>
          <Stripe tone="green" id="crests">
            {t.crests}
          </Stripe>
          <Parchment>
            <Invitation
              title={t.crestsEmpty.title}
              action={<RibbonLink href={forms}>{t.crestsEmpty.action}</RibbonLink>}
            >
              {t.crestsEmpty.text}
            </Invitation>
          </Parchment>
        </>
      )}

      <Stripe tone="green" id="around">
        {t.around}
      </Stripe>
      <Parchment>
        <RegionMap
          label={map('label')}
          listLabel={map('list')}
          regions={useRegionLinks()}
          mark={{ name, at: PLACE }}
        />
        <Rows
          label={t.around}
          rows={village.around.map((row, index) => ({ ...row, href: `#around-${index}` }))}
        />
      </Parchment>

      {!isEmpty && (
        <>
          <Stripe tone="red">{t.give}</Stripe>
          <Parchment>
            <Lead>{t.giveText}</Lead>
            <RibbonLink href={forms}>{t.giveAction}</RibbonLink>
          </Parchment>
        </>
      )}
    </Sample>
  );
}
