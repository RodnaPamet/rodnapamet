'use client';

import { Choices } from '@rodnapamet/ui';
import { Step, type Question } from './Step.tsx';
import { textIn } from './text-in.ts';

export type LivingTexts = Readonly<
  Record<'title' | 'about' | 'question' | 'yes' | 'no', string>
> & { readonly wrong: Readonly<Record<'showsLiving', string>> };

const FIELDS = ['showsLiving'];

/** Whether somebody can be recognised who may be alive. Then one of us looks at it first. */
export function Living({ texts, ...question }: Question & { readonly texts: LivingTexts }) {
  const { showsLiving } = question.draft;
  const answers = { yes: true, no: false } as const;
  return (
    <Step
      title={texts.title}
      fields={FIELDS}
      wrongs={texts.wrong}
      question={question}
      read={(entries) => {
        const said = textIn(entries, 'showsLiving') as keyof typeof answers | null;
        return { showsLiving: said && answers[said] };
      }}
    >
      {() => (
        <>
          <p>{texts.about}</p>
          <Choices
            question={texts.question}
            name="showsLiving"
            options={[
              { value: 'yes', text: texts.yes },
              { value: 'no', text: texts.no },
            ]}
            chosen={showsLiving === null ? [] : [showsLiving ? 'yes' : 'no']}
          />
        </>
      )}
    </Step>
  );
}
