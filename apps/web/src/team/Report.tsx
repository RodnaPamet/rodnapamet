'use client';

import type { ListedReports, OpenedReport } from '@rodnapamet/contracts';
import { ANSWER_WORDS, containsEgn } from '@rodnapamet/domain';
import { Alert, Facts, Lead, SelectField, TextArea, TextButton } from '@rodnapamet/ui';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/locales.ts';
import { Lines } from '../texts/Lines.tsx';
import { TeamForm } from './TeamForm.tsx';
import { filled, type ReportTexts } from './texts.ts';

/** What every part of the page with the reports needs. */
export interface AboutReport {
  /** Where an answer goes, the pages of items, and the page on which we review them. */
  readonly paths: Readonly<Record<'answer' | 'items' | 'review', string>>;
  readonly language: Locale;
  readonly texts: ReportTexts;
  /** Nobody is signed in any more. */
  readonly onStale: () => void;
}

interface About extends AboutReport {
  readonly report: OpenedReport;
  /** Shows all of them again. */
  readonly onClose: (words?: string) => void;
}

const FIELDS = ['outcome', 'answer'];

/** What somebody says about an item, what we have said to that, and the form for our answer. */
export function Report(about: About) {
  const { report, paths, texts, onClose } = about;
  const { id, isShown } = report.item;
  return (
    <>
      <p>
        <TextButton
          onClick={() => {
            onClose();
          }}
        >
          {texts.all}
        </TextButton>
      </p>
      <Lead strong>{filled(texts.opened.title, { number: report.number })}</Lead>
      <Facts facts={factsOf(about)} />
      {report.needsAnother && <Alert>{texts.needsAnother}</Alert>}
      {!report.needsAnother && report.outcomes.length > 0 && (
        <>
          <p>
            {isShown ? texts.act.shown : texts.act.hidden}{' '}
            <a href={isShown ? paths.review : `${paths.review}#${id}`}>{texts.act.review}</a>
          </p>
          <Answer {...about} />
        </>
      )}
    </>
  );
}

function factsOf({ report, paths, language, texts }: About) {
  const { opened } = texts;
  const { item, hidAt, answers, objection } = report;
  const [first, last] = answers.map(({ answeredAt, outcome, text }, place) => ({
    name: withDay(place === 0 ? opened.answer : opened.final, answeredAt, language),
    value: (
      <>
        <p>{texts.outcomes[outcome]}</p>
        <Lines of={text} />
      </>
    ),
  }));
  const title = item.title ?? texts.untitled;
  const hidden = hidAt ? withDay(opened.hidAt, hidAt, language) : opened.hidden;
  return [
    {
      name: opened.item,
      value: item.isShown ? <a href={`${paths.items}/${item.id}`}>{title}</a> : title,
    },
    { name: opened.isShown, value: item.isShown ? opened.shown : hidden },
    { name: opened.kind, value: texts.kinds[report.kind] },
    { name: opened.sentAt, value: withDay('{day}', report.sentAt, language) },
    { name: opened.explanation, value: <Lines of={report.explanation} /> },
    { name: opened.name, value: report.name ?? opened.nobody },
    { name: opened.email, value: report.email ?? opened.nobody },
    { name: opened.language, value: opened.languages[report.language] },
    first,
    objection && {
      name: withDay(opened.objection, objection.objectedAt, language),
      value: <Lines of={objection.text} />,
    },
    last,
  ].flatMap((fact) => fact ?? []);
}

/** Says what has been done and why. Whoever reported reads it on the page of their receipt. */
function Answer({ report, paths, texts, onClose, onStale }: About) {
  const { answer } = texts;
  return (
    <>
      <p>
        {answer.how} {report.objection && answer.last}
      </p>
      <TeamForm
        path={paths.answer.replace('{id}', report.id)}
        fields={FIELDS}
        read={(entries) => {
          const text = entries.get('answer') as string;
          return containsEgn(text) ? ['answer'] : { outcome: entries.get('outcome'), answer: text };
        }}
        wrongs={{ outcome: answer.choose, answer: filled(answer.wrong, ANSWER_WORDS) }}
        texts={{ ...texts, ...answer }}
        onDone={() => {
          onClose(answer.done);
        }}
        onStale={onStale}
      >
        {(wrong) => (
          <>
            <SelectField
              label={answer.outcome}
              name="outcome"
              autoComplete="off"
              required
              // Nobody says by leaving a field as it is that all is well.
              defaultValue=""
              error={wrong['outcome']}
            >
              <option value="">{answer.choose}</option>
              {report.outcomes.map((outcome) => (
                <option key={outcome} value={outcome}>
                  {texts.outcomes[outcome]}
                </option>
              ))}
            </SelectField>
            <TextArea
              label={answer.text}
              name="answer"
              autoComplete="off"
              required
              rows={6}
              minLength={ANSWER_WORDS.min}
              maxLength={ANSWER_WORDS.max}
              hint={filled(answer.hint, { count: ANSWER_WORDS.max })}
              error={wrong['answer']}
            />
          </>
        )}
      </TeamForm>
    </>
  );
}

/** Since when a report waits for us, or what we have said last. */
export function stateOf(
  { waitsSince, isObjectedTo, outcome }: ListedReports['reports'][number],
  { states, outcomes }: Pick<ReportTexts, 'states' | 'outcomes'>,
  language: Locale,
): string {
  if (waitsSince)
    return withDay(isObjectedTo ? states.objected : states.waits, waitsSince, language);
  return outcome ? outcomes[outcome] : '';
}
