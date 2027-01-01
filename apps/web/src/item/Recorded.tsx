import type { PublicRecording } from '@rodnapamet/core/archive';
import { clockOf } from '@rodnapamet/domain';
import type { PlayerPart } from '@rodnapamet/ui';
import { useLocale } from 'next-intl';
import { filled } from '../forms/filled.ts';
import { MESSAGES } from '../i18n/messages.ts';
import { addressOf } from '../shell/places.ts';
import { FindWordsLater, ListeningLater } from './later.tsx';

/** What there is to hear of a recording. */
export function Recorded({ id, item }: { readonly id: string; readonly item: PublicRecording }) {
  const locale = useLocale();
  const { item: texts, interview } = MESSAGES[locale];
  const { listen: words, spoken } = texts;
  const address = `/api/v1/archive/items/${id}`;
  const language = item.language ?? undefined;
  const nameOf = (number: number) => filled(words.part, { number });
  const [first, ...others] = item.sounds.map(({ seconds, wave }, place): PlayerPart => ({
    ...{ name: nameOf(place + 1), seconds, wave },
    src: `${address}/parts/${String(place + 1)}/sound`,
  }));
  if (!first) return null;
  const questions = Object.values(interview.questions);
  const { loading, failed, again } = texts.reader;
  const { find, ...read } = spoken;
  const text = {
    ...{ address, language },
    toCorrect: `${addressOf('/popravka/tekst', locale)}#${id}`,
    words: { ...read, loading, failed, again },
  };
  return (
    <>
      <ListeningLater
        title={item.title}
        parts={[first, ...others]}
        chapters={item.chapters.map(({ part, second, question, title }) => ({
          ...{ part: part - 1, second },
          name: title ?? questions[(question ?? 0) - 1] ?? '',
          at: others.length > 0 ? `${nameOf(part)}, ${clockOf(second)}` : clockOf(second),
        }))}
        isMuted={item.isMuted}
        text={item.isWritten ? text : undefined}
        words={words}
      />
      {item.isWritten && (
        <div style={{ marginTop: 24 }}>
          <FindWordsLater
            {...{ address, language }}
            words={{ ...find, page: others.length > 0 ? find.inPart : find.page }}
            again={again}
          />
        </div>
      )}
    </>
  );
}
