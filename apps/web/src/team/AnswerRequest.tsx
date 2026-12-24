'use client';

import type { OpenedRequest } from '@rodnapamet/contracts';
import { containsEgn } from '@rodnapamet/domain';
import { Alert, SelectField, TextArea } from '@rodnapamet/ui';
import type { AboutRequest } from './Request.tsx';
import { TeamForm } from './TeamForm.tsx';
import { filled } from './texts.ts';

interface About extends Pick<AboutRequest, 'paths' | 'limits' | 'texts' | 'search' | 'onStale'> {
  readonly request: OpenedRequest;
  readonly onDone: () => void;
}

const EXTEND_FIELDS = ['because'];
const ANSWER_FIELDS = ['outcome', 'text'];

/** Takes two more months. The law asks us to say why. */
export function ExtendRequest({ request, paths, limits, texts, search, onDone, onStale }: About) {
  const { extend } = texts;
  return (
    <TeamForm
      path={paths.extend.replace('{id}', request.id)}
      fields={EXTEND_FIELDS}
      read={(entries) => {
        const because = entries.get('because') as string;
        return containsEgn(because) ? EXTEND_FIELDS : { because };
      }}
      wrongs={{ because: extend.wrong }}
      texts={{ ...search, gone: texts.gone, ...extend }}
      onDone={onDone}
      onStale={onStale}
    >
      {(wrong) => (
        <TextArea
          label={extend.because}
          name="because"
          autoComplete="off"
          required
          rows={4}
          maxLength={limits.because}
          hint={filled(extend.hint, { count: limits.because })}
          error={wrong['because']}
        />
      )}
    </TeamForm>
  );
}

/** Ends a request for good, with a letter to whoever asked. */
export function AnswerRequest({ request, paths, limits, texts, search, onDone, onStale }: About) {
  const { answer } = texts;
  const { wish, email } = request;
  const leaving = request.deceased.filter(({ leavesAt }) => leavesAt !== null);
  const isWithoutCopy = wish === 'copy' && leaving.some(({ copiedAt }) => copiedAt === null);
  return (
    <>
      <p>{answer.how}</p>
      {isWithoutCopy && <Alert>{answer.noCopy}</Alert>}
      {leaving.length > 0 && <p>{answer.refusing}</p>}
      <TeamForm
        path={paths.answer.replace('{id}', request.id)}
        fields={ANSWER_FIELDS}
        read={(entries) => {
          const text = entries.get('text') as string;
          return containsEgn(text) ? ['text'] : { outcome: entries.get('outcome'), text };
        }}
        wrongs={{ outcome: answer.choose, text: answer.wrong }}
        texts={{ ...search, gone: texts.gone, ...answer }}
        onDone={onDone}
        onStale={onStale}
      >
        {(wrong) => (
          <>
            <SelectField
              label={answer.outcome}
              name="outcome"
              autoComplete="off"
              required
              // Nobody chooses the end of an account by leaving a field as it is.
              defaultValue=""
              error={wrong['outcome']}
            >
              <option value="">{answer.choose}</option>
              <option value="done">{answer.outcomes.done}</option>
              <option value="refused">{answer.outcomes.refused}</option>
            </SelectField>
            <TextArea
              label={answer.text}
              name="text"
              autoComplete="off"
              required
              rows={8}
              maxLength={limits.answer}
              hint={filled(answer.hint, { count: limits.answer, email })}
              error={wrong['text']}
            />
          </>
        )}
      </TeamForm>
    </>
  );
}
