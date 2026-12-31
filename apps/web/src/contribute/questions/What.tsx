'use client';

import { LONGEST_DESCRIPTION, TITLE_LENGTH } from '@rodnapamet/domain';
import { TextArea, TextField } from '@rodnapamet/ui';
import { Step, type Question } from './Step.tsx';
import { textIn } from './text-in.ts';

export type WhatTexts = Readonly<
  Record<'title' | 'name' | 'nameHint' | 'story' | 'storyHint', string>
> & { readonly wrong: Readonly<Record<'title' | 'description', string>> };

const FIELDS = ['title', 'description'];

/** What there is to see, and what the family tells about it. */
export function What({ texts, ...question }: Question & { readonly texts: WhatTexts }) {
  const { title, description } = question.draft;
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      read={(entries) => ({
        title: textIn(entries, 'title'),
        description: textIn(entries, 'description'),
      })}
    >
      {(wrong) => (
        <>
          <TextField
            label={texts.name}
            hint={texts.nameHint}
            name="title"
            required
            minLength={TITLE_LENGTH.min}
            maxLength={TITLE_LENGTH.max}
            autoComplete="off"
            defaultValue={title ?? ''}
            error={wrong['title']}
          />
          <TextArea
            label={texts.story}
            hint={texts.storyHint}
            name="description"
            rows={6}
            maxLength={LONGEST_DESCRIPTION}
            defaultValue={description ?? ''}
            error={wrong['description']}
          />
        </>
      )}
    </Step>
  );
}
