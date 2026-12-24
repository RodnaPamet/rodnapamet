'use client';

import type { OpenedRequest } from '@rodnapamet/contracts';
import { dayInBulgaria } from '@rodnapamet/domain';
import { Alert, Facts, Fold, Lead, TextButton } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { withDay } from '../accounts/day.ts';
import type { Locale } from '../i18n/routing.ts';
import { AnswerRequest, ExtendRequest } from './AnswerRequest.tsx';
import { Deceased } from './Deceased.tsx';
import { filled, type DeskTexts, type SearchTexts } from './texts.ts';

/** What every part of the page with the requests needs. */
export interface AboutRequest {
  readonly paths: Readonly<
    Record<'extend' | 'answer' | 'report' | 'copy' | 'find' | 'team', string>
  >;
  readonly language: Locale;
  /** How many characters fit in a reason and in an answer. */
  readonly limits: Readonly<Record<'because' | 'answer', number>>;
  readonly texts: DeskTexts;
  readonly search: SearchTexts;
  /** Nobody is signed in any more. */
  readonly onStale: () => void;
}

/** A request that somebody of our team has opened, and everything that they may do with it. */
export function Request({
  request,
  open,
  onChange,
  onCopied,
  ...about
}: AboutRequest & {
  readonly request: OpenedRequest;
  /** The button that opens another one. */
  readonly open: (id: string, number: string) => ReactNode;
  /** Shows the request as it is now, or all of them again. Opening it anew would be written down. */
  readonly onChange: (request: OpenedRequest | undefined, words?: string) => void;
  readonly onCopied: (request: OpenedRequest) => void;
}) {
  const { language, texts } = about;
  const { opened } = texts;
  const isOpen = request.closedAt === null;
  const subject = texts.subjects[request.subject];
  const facts: readonly (readonly [name: string, value: ReactNode])[] = [
    [opened.from, request.name],
    [opened.email, request.email],
    [opened.language, opened.languages[request.language]],
    [opened.about, request.personName === null ? subject : `${subject}: ${request.personName}`],
    [opened.wish, texts.wishes[request.wish]],
    [opened.askedAt, withDay('{day}', request.askedAt, language)],
    [opened.state, stateOf(request, texts.states, language)],
    [opened.details, <Lines key="details" of={request.details} />],
    [opened.because, request.extendedBecause],
    [opened.answer, request.answer !== null && <Lines key="answer" of={request.answer} />],
  ];
  return (
    <>
      <p>
        <TextButton
          onClick={() => {
            onChange(undefined);
          }}
        >
          {texts.all}
        </TextButton>
      </p>
      <Lead strong>{filled(opened.title, { number: request.number })}</Lead>
      <Facts facts={facts.flatMap(([name, value]) => (value ? { name, value } : []))} />
      {request.others.length > 0 && (
        <Alert>
          {texts.others}
          {request.others.map(({ id, number }) => (
            <p key={id}>{open(id, number)}</p>
          ))}
        </Alert>
      )}
      {request.subject === 'deceased' && (
        <Deceased request={request} onChange={onChange} onCopied={onCopied} {...about} />
      )}
      {request.canExtend && (
        <Fold title={texts.extend.title}>
          <ExtendRequest
            request={request}
            onDone={() => {
              onChange(undefined, texts.extend.done);
            }}
            {...about}
          />
        </Fold>
      )}
      {isOpen && (
        <Fold title={texts.answer.title}>
          <AnswerRequest
            request={request}
            onDone={() => {
              onChange(undefined, texts.answer.done);
            }}
            {...about}
          />
        </Fold>
      )}
    </>
  );
}

/** What somebody has written, line by line. */
const Lines = ({ of }: { readonly of: string }) =>
  of.split(/\s*\n\s*/u).map((line, at) => <p key={at}>{line}</p>);

/** Whether a request waits, and until when, or how it ended. */
export function stateOf(
  request: Pick<OpenedRequest, 'closedAt' | 'outcome' | 'answerBy' | 'isExtended'>,
  texts: DeskTexts['states'],
  language: Locale,
): string {
  const { closedAt, outcome, answerBy, isExtended } = request;
  if (closedAt !== null) return withDay(texts[outcome ?? 'done'], closedAt, language);
  const isLate = answerBy < dayInBulgaria(new Date());
  const due = withDay(isLate ? texts.late : texts.due, answerBy, language);
  return isExtended ? `${due}, ${texts.extended}` : due;
}
