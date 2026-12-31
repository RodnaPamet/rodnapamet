import {
  Card,
  Cards,
  Facts,
  Lead,
  Parchment,
  RibbonButton,
  Stripe,
  TextArea,
  TextButton,
  Viewer,
} from '@rodnapamet/ui';
import { useLocale } from 'next-intl';
import Image from 'next/image';
import { MEDIA } from '../media.ts';
import { addressOf } from '../shell/places.ts';
import { photo } from './photo.tsx';
import { Sample } from './Sample.tsx';
import { SampleForm } from './SampleForm.tsx';
import { useTexts } from './texts.ts';

const HERE = '/obraztsi/arhiv';

/** The photograph itself, then two others of the same place. */
const FILES = [
  MEDIA.house,
  { src: MEDIA.village, width: 1800, height: 1200 },
  { src: MEDIA.tree, width: 1200, height: 1800 },
];

/** One thing in an archive: what it is, who told us, and what one may do with it. */
export function ArchiveItem() {
  const { item: t, village, nothingSaved } = useTexts();
  const locale = useLocale();
  const others = village.archive.slice(2, 5);
  return (
    <Sample here={HERE}>
      <Stripe tone="red" level={1}>
        {t.title}
      </Stripe>
      <Parchment>
        <Lead>
          {t.from} <a href={addressOf('/obraztsi/selo', locale)}>{village.name}</a>
        </Lead>
        <Viewer
          labels={t.viewer}
          pictures={FILES.map((file, index) => ({
            title: t.pictures[index]?.title ?? '',
            small: (
              <Image
                {...file}
                alt=""
                sizes={index === 0 ? '(width < 1024px) 100vw, 1000px' : '120px'}
                loading={index === 0 ? 'eager' : 'lazy'}
              />
            ),
            large: <Image {...file} alt={t.pictures[index]?.about ?? ''} sizes="100vw" />,
            ratio: file.width / file.height,
          }))}
        />
        <p>{t.hint}</p>
        {t.story.map((part) => (
          <Lead key={part}>{part}</Lead>
        ))}
        <p>{t.people}</p>
        <Facts facts={t.facts} />
        <SampleForm label={t.actionsLabel} answer={nothingSaved}>
          {t.actions.map((action, index) =>
            index === 0 ? (
              <RibbonButton type="submit" key={action}>
                {action}
              </RibbonButton>
            ) : (
              <TextButton type="submit" key={action}>
                {action}
              </TextButton>
            ),
          )}
        </SampleForm>
      </Parchment>

      <Stripe tone="green">{t.ask}</Stripe>
      <Parchment>
        <Lead>{t.askText}</Lead>
        <SampleForm label={t.ask} answer={nothingSaved}>
          <TextArea label={t.answer} name="answer" />
          <RibbonButton type="submit">{t.send}</RibbonButton>
        </SampleForm>
      </Parchment>

      <Stripe tone="green">{t.more}</Stripe>
      <Parchment>
        <Cards label={t.more}>
          {others.map(({ kind, title, about }, index) => (
            <Card
              key={title}
              href={addressOf(HERE, locale)}
              kind={kind}
              title={title}
              {...(index === 0 && { picture: photo(MEDIA.tree) })}
              tone={index === 1 ? 'red' : 'green'}
            >
              {about}
            </Card>
          ))}
        </Cards>
      </Parchment>
    </Sample>
  );
}
