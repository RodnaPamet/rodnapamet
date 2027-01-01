import type { PublicRecording } from '@rodnapamet/core/archive';
import { clockOf } from '@rodnapamet/domain';
import type { PlayerPart } from '@rodnapamet/ui';
import { useLocale } from 'next-intl';
import { filled } from '../forms/filled.ts';
import { MESSAGES } from '../i18n/messages.ts';
import { ListeningLater } from './later.tsx';

/** What there is to hear of a recording. */
export function Recorded({ id, item }: { readonly id: string; readonly item: PublicRecording }) {
  const { item: texts, interview } = MESSAGES[useLocale()];
  const words = texts.listen;
  const nameOf = (number: number) => filled(words.part, { number });
  const [first, ...others] = item.sounds.map(({ seconds, wave }, place): PlayerPart => ({
    ...{ name: nameOf(place + 1), seconds, wave },
    src: `/api/v1/archive/items/${id}/parts/${String(place + 1)}/sound`,
  }));
  if (!first) return null;
  const questions = Object.values(interview.questions);
  return (
    <ListeningLater
      title={item.title}
      parts={[first, ...others]}
      chapters={item.chapters.map(({ part, second, question, title }) => ({
        ...{ part: part - 1, second },
        name: title ?? questions[(question ?? 0) - 1] ?? '',
        at: others.length > 0 ? `${nameOf(part)}, ${clockOf(second)}` : clockOf(second),
      }))}
      isMuted={item.isMuted}
      words={words}
    />
  );
}
