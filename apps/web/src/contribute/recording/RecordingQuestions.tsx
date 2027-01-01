'use client';

import type { DraftWish, OwnItemPage } from '@rodnapamet/contracts';
import { MOST_SPEAKERS } from '@rodnapamet/domain';
import { Alert, type Moment, Player, type PlayerControl, type PlayerWords } from '@rodnapamet/ui';
import { type ComponentProps, type ReactNode, Suspense, useRef, useState } from 'react';
import { withMoment } from '../../accounts/day.ts';
import { filled } from '../../forms/filled.ts';
import type { Locale } from '../../i18n/routing.ts';
import { draftOf, isLongAgo, keeperOf } from '../draft.ts';
import type { Agreement } from '../questions/Asking.tsx';
import type { LivingTexts } from '../questions/Living.tsx';
import { Named } from '../questions/Named.tsx';
import { Rights, type RightsTexts } from '../questions/Rights.tsx';
import { type Answered, Send, type SendTexts } from '../questions/Send.tsx';
import type { Keep, Question, StepTexts } from '../questions/Step.tsx';
import { What, type WhatTexts } from '../questions/What.tsx';
import { When, type WhenTexts } from '../questions/When.tsx';
import { Where, type WhereTexts } from '../questions/Where.tsx';
import { Who, type WhoTexts } from '../questions/Who.tsx';
import { Whom, type WhomTexts } from '../questions/Whom.tsx';
import { type DateTexts, sayDate } from '../say-date.ts';
import type { Agreements } from './Agreeing.tsx';
import { Chapters, type ChaptersTexts } from './Chapters.tsx';
import { Consents, type ConsentsTexts } from './Consents.tsx';
import { Form, type FormTexts } from './Form.tsx';
import {
  type Heard,
  interviewKeeperOf,
  interviewOf,
  inTheirOrder,
  type OwnInterview,
  type Part,
  type WholeInterview,
} from './interview.ts';
import { Muting, type MutingTexts } from './Muting.tsx';
import { Speakers, type SpeakersTexts } from './Speakers.tsx';
import { useSpeech } from './use-speech.ts';
import { Written, type WrittenTexts } from './Written.tsx';

export interface RecordingTexts extends StepTexts {
  readonly what: WhatTexts;
  readonly form: FormTexts;
  readonly chapters: ChaptersTexts & { readonly count: string };
  readonly when: WhenTexts;
  readonly where: WhereTexts;
  readonly speakers: SpeakersTexts;
  readonly consent: ConsentsTexts & { readonly count: string };
  readonly who: WhoTexts;
  readonly rights: RightsTexts;
  readonly whom: WhomTexts;
  readonly living: LivingTexts;
  readonly muted: MutingTexts & { readonly count: string };
  readonly written: WrittenTexts & { readonly count: string };
  readonly send: SendTexts;
  readonly dates: DateTexts;
  /** The words of the questions that we propose, the first one first. */
  readonly questions: readonly string[];
  readonly player: PlayerWords;
  /** What a recording is called that has no title yet. */
  readonly recording: string;
  /** With "{number}". */
  readonly part: string;
  readonly waiting: string;
}

const QUESTIONS = [
  ...(['what', 'form', 'chapters', 'when', 'where', 'speakers', 'consent'] as const),
  ...(['who', 'rights', 'whom', 'living', 'muted', 'written'] as const),
] as const;
type Name = (typeof QUESTIONS)[number];

const ofSpeakers = (field: string) =>
  Array.from(
    { length: MOST_SPEAKERS },
    (_, place) => `interview.speakers.${String(place)}.${field}`,
  );

/** The fields that the server names when a question has no answer yet. */
const FIELDS: Readonly<Record<Name, readonly string[]>> = {
  what: ['title'],
  form: ['interview.form', 'interview.story'],
  chapters: [],
  when: ['date', 'dated'],
  where: ['settlements'],
  speakers: ['interview.speakers', ...ofSpeakers('age')],
  consent: ofSpeakers('consent'),
  who: ['mentions'],
  rights: ['holder', 'institution', 'rights', 'rightsNote'],
  whom: ['giver'],
  living: ['showsLiving'],
  muted: [],
  written: [],
};

/** Nobody has given the contributor what they have recorded themselves. */
const withGiver =
  (keep: Keep): Keep =>
  (changes) =>
    keep(changes.rights === 'own_work' ? { ...changes, giver: null } : changes);

/** Asks about a recording, one question at a time beneath its player, and hands it over at the end. */
export function RecordingQuestions({
  item,
  interview: told,
  parts,
  nameOf,
  paths,
  texts,
  words,
  agreements: { lent, page, ...agreements },
  language,
  onLook,
  onChanged,
}: {
  readonly item: OwnItemPage;
  readonly interview: OwnInterview;
  /** Those that are checked already. */
  readonly parts: readonly Part[];
  /** What the first file is called, the second one, and so on. */
  readonly nameOf: (number: number) => string;
  /** With the number of the item in them already. */
  readonly paths: Readonly<
    Record<
      'keep' | 'interview' | 'agree' | 'written' | 'program' | 'send' | 'removeFile' | 'search',
      string
    >
  >;
  readonly texts: RecordingTexts;
  readonly words: ComponentProps<typeof Where>['words'];
  /** "page": where whoever has no account takes back to what they have agreed. */
  readonly agreements: Agreements & { readonly lent: Agreement; readonly page: string };
  readonly language: Locale;
  /** Something about the speakers has changed. */
  readonly onLook: () => void;
  /** The item is not what this page has read any more. */
  readonly onChanged: () => void;
}) {
  const [draft, setDraft] = useState<DraftWish>(() => draftOf(item));
  const [interview, setInterview] = useState<WholeInterview>(() => interviewOf(told, item.files));
  const [places, setPlaces] = useState<ComponentProps<typeof Where>['places']>(item.places);
  const [homes, setHomes] = useState<ComponentProps<typeof Speakers>['homes']>(told.homes);
  const [givers, setGivers] = useState(item.givers);
  /** Whoever comes back to an answered draft begins at its end. */
  const [turn, setTurn] = useState<Name | 'send'>(item.facts.title === null ? 'what' : 'send');
  const speech = useSpeech({
    path: paths.written,
    program: told.hasProgram ? paths.program : undefined,
    written: told.written,
  });
  const player = useRef<PlayerControl>(null);
  const [moment, setMoment] = useState<Moment>({ part: 0, second: 0 });

  const questions = QUESTIONS.filter(
    (one) =>
      (one !== 'living' || !isLongAgo(draft)) &&
      (one !== 'whom' || draft.rights !== 'own_work') &&
      (one !== 'muted' || draft.showsLiving === true || interview.muted.length > 0),
  );
  const order = QUESTIONS.findIndex((one) => one === turn);
  /** An answer can make the question after it needless. */
  const step =
    turn === 'send'
      ? turn
      : (QUESTIONS.slice(order).find((one) => questions.includes(one)) ?? 'send');
  const place = step === 'send' ? questions.length : questions.indexOf(step);
  const at = parts[moment.part];
  const now = at && { file: at.file, second: Math.floor(moment.second) };
  const listen = ({ file, second }: Heard) => {
    player.current?.playFrom({ part: parts.findIndex((part) => part.file === file), second });
  };

  const go = (to: number) => () => {
    setTurn(questions[to] ?? 'send');
  };
  const way = {
    ...{ number: place + 1, count: questions.length, common: texts },
    onNext: () => {
      setTurn(QUESTIONS[QUESTIONS.findIndex((one) => one === step) + 1] ?? 'send');
    },
    onBack: place === 0 ? undefined : go(place - 1),
  };
  const question: Question = { ...way, draft, keep: keeperOf(paths.keep, draft, setDraft) };
  const asking: Question<WholeInterview> = {
    ...{ ...way, draft: interview },
    keep: interviewKeeperOf(paths.interview, interview, setInterview),
  };

  const asked: Readonly<Record<Name, () => ReactNode>> = {
    what: () => <What {...question} texts={texts.what} />,
    form: () => <Form {...asking} texts={texts.form} questions={texts.questions} />,
    chapters: () => (
      <Chapters
        {...{ ...asking, parts, now, texts: texts.chapters, questions: texts.questions }}
        onListen={listen}
        onChapters={(chapters) => {
          setInterview({ ...interview, chapters });
        }}
      />
    ),
    when: () => (
      <Suspense fallback={null}>
        <When {...question} texts={texts.when} dates={texts.dates} language={language} />
      </Suspense>
    ),
    where: () => (
      <Where
        {...question}
        {...{ texts: texts.where, places, search: paths.search, words, language }}
        onPlaces={setPlaces}
      />
    ),
    speakers: () => (
      <Speakers
        {...{ ...asking, texts: texts.speakers, homes, search: paths.search, words, language }}
        onSpeakers={(speakers) => {
          setInterview({ ...interview, speakers });
        }}
        onHome={({ id, name }) => {
          setHomes([{ id, name }, ...homes]);
        }}
        onKept={onLook}
      />
    ),
    consent: () => (
      <Consents
        {...{ ...asking, texts: texts.consent, slip: texts.living.slip, told: told.speakers }}
        {...{ path: paths.agree, agreements, parts, now, page, language }}
        onListen={listen}
        onGiven={onLook}
      />
    ),
    who: () => (
      <Who
        {...question}
        texts={texts.who}
        onPeople={(mentions) => {
          setDraft({ ...draft, mentions });
        }}
        onPoint={undefined}
      />
    ),
    rights: () => <Rights {...question} keep={withGiver(question.keep)} texts={texts.rights} />,
    whom: () => (
      <Whom
        {...{ ...question, givers, page, language, texts: texts.whom, agreement: lent }}
        {...{ asking: texts.living.agree, slip: texts.living.slip }}
        onGiver={(giver) => {
          setGivers([giver, ...givers]);
        }}
      />
    ),
    living: () => <Named {...question} texts={texts.living} />,
    muted: () => (
      <Muting
        {...{ ...asking, parts, now, texts: texts.muted }}
        onListen={listen}
        onMuted={(muted) => {
          setInterview({ ...interview, muted });
        }}
      />
    ),
    written: () => (
      <Written
        {...{ ...way, parts, now, speech, texts: texts.written }}
        {...{ muted: interview.muted, path: paths.written }}
        onListen={listen}
      />
    ),
  };

  const ready = () => {
    const giver = givers.find(({ id }) => id === draft.giver);
    const { form, story, chapters, speakers, muted } = interview;
    const agreed = told.speakers.filter(({ consent }) => consent?.worth === 'stands').length;
    const said: Readonly<Record<Name, string | null>> = {
      what: draft.title,
      form: story ? texts.form.stories[story] : form && texts.form.forms[form],
      chapters: filled(texts.chapters.count, { count: chapters.length }),
      when: draft.date ? sayDate(draft.date.edtf, texts.dates, language) : draft.dated,
      where: places.map(({ name }) => name).join(', ') || null,
      speakers: speakers.map(({ name }) => name).join(', ') || null,
      consent: filled(texts.consent.count, { count: agreed, all: speakers.length }),
      who: draft.mentions.map(({ name }) => name).join(', ') || null,
      rights: draft.rights && texts.rights.choices[draft.rights],
      whom: giver
        ? withMoment(texts.whom.given, giver.givenAt, language)
        : draft.giver === null && draft.holder !== null
          ? texts.whom.own
          : null,
      living:
        draft.showsLiving === null ? null : draft.showsLiving ? texts.living.yes : texts.living.no,
      muted: filled(texts.muted.count, {
        count: muted.reduce((sum, { moments }) => sum + moments.length, 0),
      }),
      written: filled(texts.written.count, {
        ...{ count: item.files.filter(({ id }) => speech.has(id)).length, all: item.files.length },
      }),
    };
    const answers: readonly Answered[] = questions.map((one, where) => ({
      ...{ title: texts[one].title, answer: said[one], fields: FIELDS[one], onChange: go(where) },
    }));
    return (
      <Send
        {...{ answers, files: item.files, paths, texts: texts.send }}
        nameOf={item.files.length > 1 ? nameOf : undefined}
        onSent={onChanged}
        onStale={onChanged}
      />
    );
  };

  const [first, ...others] = parts;
  return (
    <>
      {first === undefined ? (
        <Alert>{texts.waiting}</Alert>
      ) : (
        <Player
          label={draft.title ?? texts.recording}
          parts={[first, ...others]}
          marks={inTheirOrder(interview.chapters, parts).map(({ file, second }) => ({
            ...{ part: parts.findIndex((part) => part.file === file), second },
          }))}
          words={texts.player}
          control={player}
          onMove={setMoment}
        />
      )}
      {step === 'send' ? ready() : asked[step]()}
    </>
  );
}
