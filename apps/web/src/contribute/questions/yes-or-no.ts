import { textIn } from './text-in.ts';

const ANSWERS = { yes: true, no: false } as const;

/** Whether there is somebody who may be alive, or null without an answer. */
export const livingIn = (entries: FormData): boolean | null => {
  const said = textIn(entries, 'showsLiving') as keyof typeof ANSWERS | null;
  return said && ANSWERS[said];
};

/** The two answers, and the one that was given already. */
export const yesOrNo = (
  texts: Readonly<Record<'yes' | 'no', string>>,
  showsLiving: boolean | null,
) => ({
  name: 'showsLiving',
  options: (['yes', 'no'] as const).map((value) => ({ value, text: texts[value] })),
  chosen: showsLiving === null ? [] : [showsLiving ? 'yes' : 'no'],
});
