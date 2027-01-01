'use client';

import type { InterviewBody } from '@rodnapamet/contracts';
import {
  INTERVIEW_FORMS,
  STORY_KINDS,
  type InterviewForm,
  type StoryKind,
} from '@rodnapamet/domain';
import { Alert, Choices } from '@rodnapamet/ui';
import { useState } from 'react';
import { Step, type Question } from '../questions/Step.tsx';
import { textIn } from '../questions/text-in.ts';
import { formIn, oneOf, withForm } from './interview.ts';

export type FormTexts = Readonly<Record<'title' | 'question' | 'story', string>> & {
  readonly forms: Readonly<Record<InterviewForm, string>>;
  readonly hints: Readonly<Record<InterviewForm, string>>;
  readonly stories: Readonly<Record<StoryKind, string>>;
  readonly wrong: Readonly<Record<'form' | 'story', string>>;
};

const FIELDS = ['form', 'story'];

/** Whether somebody has answered our questions, has told a story, or has just talked. */
export function Form({
  texts,
  questions,
  ...question
}: Question<InterviewBody> & {
  readonly texts: FormTexts;
  /** The words of the questions, the first one first. */
  readonly questions: readonly string[];
}) {
  const { draft } = question;
  const [form, setForm] = useState(draft.form);
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      onChange={(entries) => {
        setForm(formIn(textIn(entries, 'form')));
      }}
      read={(entries) => {
        const said = formIn(textIn(entries, 'form'));
        const story = said === 'story' ? oneOf(STORY_KINDS, textIn(entries, 'story')) : null;
        if (said === null) return { wrong: ['form'] };
        if (said === 'story' && story === null) return { wrong: ['story'] };
        return { form: said, story, chapters: withForm(draft.chapters, said, questions) };
      }}
    >
      {(wrong) => (
        <>
          <Choices
            question={texts.question}
            name="form"
            options={INTERVIEW_FORMS.map((value) => ({
              ...{ value, text: texts.forms[value], hint: texts.hints[value] },
            }))}
            chosen={draft.form === null ? [] : [draft.form]}
          />
          {wrong['form'] && <Alert tone="error">{wrong['form']}</Alert>}
          {form === 'story' && (
            <Choices
              question={texts.story}
              name="story"
              options={STORY_KINDS.map((value) => ({ value, text: texts.stories[value] }))}
              chosen={draft.story === null ? [] : [draft.story]}
            />
          )}
          {wrong['story'] && <Alert tone="error">{wrong['story']}</Alert>}
        </>
      )}
    </Step>
  );
}
