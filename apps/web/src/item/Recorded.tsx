import type { PublicRecording } from '@rodnapamet/core/archive';
import { useLocale } from 'next-intl';
import { MESSAGES } from '../i18n/messages.ts';
import { addressOf } from '../shell/places.ts';
import { FindWordsLater, ListeningLater } from './later.tsx';
import { soundOf } from './sound.ts';

/** What there is to hear of a recording. */
export function Recorded({ id, item }: { readonly id: string; readonly item: PublicRecording }) {
  const locale = useLocale();
  const { item: texts, interview } = MESSAGES[locale];
  const { listen: words, spoken } = texts;
  const address = `/api/v1/archive/items/${id}`;
  const language = item.language ?? undefined;
  const questions = Object.values(interview.questions);
  const sound = soundOf(item, address, { part: words.part, questions });
  if (!sound) return null;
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
        {...sound}
        isMuted={item.isMuted}
        text={item.isWritten ? text : undefined}
        words={words}
      />
      {item.isWritten && (
        <div style={{ marginTop: 24 }}>
          <FindWordsLater
            {...{ address, language }}
            words={{ ...find, page: sound.parts.length > 1 ? find.inPart : find.page }}
            again={again}
          />
        </div>
      )}
    </>
  );
}
