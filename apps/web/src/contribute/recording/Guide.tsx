import type { Purpose } from '@rodnapamet/domain';
import { useLocale, useTranslations } from 'next-intl';
import { addressOf } from '../../shell/places.ts';
import css from './Guide.module.css';

/** What somebody reads before they record a talk, with the text that is read aloud at its start. */
export function Guide({
  consents,
  questions,
}: {
  readonly consents: Readonly<
    Record<Extract<Purpose, 'recording' | 'named'>, { readonly text: string }>
  >;
  readonly questions: readonly string[];
}) {
  const t = useTranslations('interview.guide');
  const language = useLocale();
  const list = (words: React.ReactNode) => <a href={addressOf('/prinos', language)}>{words}</a>;
  return (
    <>
      <h2>{t('before.title')}</h2>
      <p>{t('before.first')}</p>
      <p>{t('before.second')}</p>
      <p>{t('before.third')}</p>
      <h2>{t('consent.title')}</h2>
      <p>{t('consent.read')}</p>
      <blockquote className={css['aloud']}>{consents.recording.text}</blockquote>
      <p>{t('consent.named')}</p>
      <blockquote className={css['aloud']}>{consents.named.text}</blockquote>
      <h2>{t('questions.title')}</h2>
      <p>{t('questions.about')}</p>
      <ol className={css['prompts']}>
        {questions.map((question) => (
          <li key={question}>{question}</li>
        ))}
      </ol>
      <p>{t('questions.or')}</p>
      <h2>{t('after.title')}</h2>
      <p>{t.rich('after.send', { list })}</p>
      <p>{t('after.wait')}</p>
    </>
  );
}
