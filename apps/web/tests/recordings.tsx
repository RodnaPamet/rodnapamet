import type { OwnItemPage } from '@rodnapamet/contracts';
import { fireEvent, screen } from '@testing-library/react';
import Page from '../app/[locale]/prinos/interviu/page.tsx';
import type { WholeInterview } from '../src/contribute/recording/interview.ts';
import { answer, answers, press } from './answers.ts';
import { show } from './show.tsx';
import { DRAFT, EMPTY, FILE, ID, next } from './telling.tsx';

export const SECOND_FILE = '018f0000-0000-7000-8000-000000000404';
export const DONKA = '018f0000-0000-7000-8000-000000000405';
export const ANA = '018f0000-0000-7000-8000-000000000406';

type OwnInterview = NonNullable<OwnItemPage['interview']>;
type Who = OwnInterview['speakers'][number]['who'];

export const donka: Who = {
  ...{ id: DONKA, name: 'баба Донка', declared: 'living', age: 84 },
  ...{ relation: 'grandparent', shownAs: 'initials' },
};
export const ana: Who = {
  ...{ id: ANA, name: 'Ана', declared: 'living', age: 30, relation: 'self', shownAs: 'age' },
};

export const SILENT: OwnInterview = {
  ...{
    form: null,
    story: null,
    chapters: [],
    speakers: [],
    homes: [],
    written: [],
    hasProgram: false,
  },
};
/** An interview along our questions in which two speak, and neither has agreed. */
export const TALK: OwnInterview = {
  ...{ ...SILENT, form: 'values' },
  speakers: [
    { who: donka, consent: null },
    { who: ana, consent: null },
  ],
};

const sound = (id: string, seconds: number) => ({
  ...{ id, type: 'audio/mpeg', size: 9, state: 'ready', views: ['original', 'sound'] },
  ...{ hidden: [], muted: [], seconds, wave: [0, 200, 90] },
});

/** A recording in two parts of which nothing is told yet. */
export const RECORDED = {
  ...{ ...DRAFT, facts: { ...EMPTY, kind: 'audio' }, interview: SILENT },
  files: [sound(FILE, 600), sound(SECOND_FILE, 90)],
};
export const named = (interview: OwnInterview) => ({
  ...{ ...RECORDED, interview },
  facts: { ...RECORDED.facts, title: 'Седенките в Трявна' },
});

/** Opens the page of a recording that the server tells like this. */
export async function openRecording(item: object, heading: string) {
  location.hash = `#${ID}`;
  answer(200, item);
  show(<Page />);
  await screen.findByRole('heading', { name: heading });
}

/** What the page has sent to be kept of the interview, the last time. */
export const told = () => {
  const [, init] =
    answers.mock.calls.findLast(
      ([to, sent]) => sent?.method === 'PUT' && (to as string).endsWith('/interview'),
    ) ?? [];
  return JSON.parse(init?.body as string) as WholeInterview;
};

/** Pulls the line of the player. */
export const moveTo = (second: number) => {
  fireEvent.change(screen.getByLabelText('Място в записа'), { target: { value: second } });
};

/** The recording plays, and has come to this place. Browsers count parts of a second as well. */
export const playsAt = (second: number) => {
  const sound = document.querySelector('audio');
  if (!sound) throw new Error('There is no sound.');
  sound.currentTime = second;
  fireEvent.timeUpdate(sound);
};

/** Goes on to the end, past the question for what is said, where nothing is to be kept. */
export async function nextToEnd() {
  await next('Какво се казва в записа?');
  press('Напред');
  await screen.findByRole('heading', { name: 'Готово ли е?' });
}
