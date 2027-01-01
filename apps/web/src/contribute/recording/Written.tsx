'use client';

import { clockOf, MOST_SPOKEN, type WrongSpeech } from '@rodnapamet/domain';
import { Alert, FileField, Loading, TextArea, TextButton } from '@rodnapamet/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useOwn } from '../../accounts/own.tsx';
import { filled } from '../../forms/filled.ts';
import { type Question, Step } from '../questions/Step.tsx';
import type { Heard, Muted, Part } from './interview.ts';
import { mistakeIn, putTime, speechIn, type Spoken } from './speech.ts';
import type { Speech } from './use-speech.ts';
import css from './Written.module.css';

type Words =
  | ('title' | 'about' | 'how' | 'muted' | 'waiting' | 'label' | 'of' | 'time' | 'again' | 'file')
  | ('fileHint' | 'brought' | 'noText' | 'kept' | 'notKept' | 'loading' | 'notLoaded' | 'retry');

export type WrittenTexts = Readonly<Record<Words, string>> & {
  readonly wrong: Readonly<Record<WrongSpeech['why'] | 'other', string>>;
};

/** A recording has ten files at most. */
const FIELDS = Array.from({ length: 10 }, (_, place) => `text.${String(place)}`);

/** So long after the last letter it is kept, without a button. */
const REST = 5_000;

/** How far back somebody listens once more who has not caught a word. */
const ONCE_MORE = 5;

/** What is said in the recording, for those who would rather read, and so that it can be found. Nobody has to write it. */
export function Written({
  texts,
  parts,
  now,
  muted,
  path,
  speech,
  onListen,
  ...question
}: Omit<Question<Spoken>, 'draft' | 'keep'> & {
  readonly texts: WrittenTexts;
  readonly parts: readonly Part[];
  /** Where the player is. Nothing while there is nothing to play. */
  readonly now: Heard | undefined;
  readonly muted: readonly Muted[];
  /** Of what is written down of one file, with "{file}" in it. */
  readonly path: string;
  readonly speech: Speech;
  readonly onListen: (place: Heard) => void;
}) {
  const [mistakes, setMistakes] = useState<Spoken>({});
  const [state, setState] = useState<'kept' | 'notKept'>();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );

  /** Names the fields with a mistake, and says at each what it is. */
  const check = (left: Spoken): string[] => {
    const found = parts.flatMap((part) => {
      const mistake = mistakeIn(left[part.file] ?? '', part, texts.wrong);
      return mistake === undefined ? [] : [[part.file, mistake] as const];
    });
    setMistakes(Object.fromEntries(found));
    return found.map(([file]) => file);
  };
  const fieldOf = (file: string) => `text.${String(parts.findIndex((part) => part.file === file))}`;
  const refuse = (files: readonly string[]) => {
    setMistakes(Object.fromEntries(files.map((file) => [file, texts.wrong.other])));
  };

  async function keepQuietly() {
    const left = speech.left();
    const wrong = check(left);
    const answer = await speech.keep(
      Object.fromEntries(Object.entries(left).filter(([file]) => !wrong.includes(file))),
    );
    if (typeof answer === 'object') refuse(answer.wrong);
    else if (answer !== 'kept') setState('notKept');
    else if (wrong.length === 0) setState('kept');
  }

  const type = (file: string, text: string) => {
    speech.onType(file, text);
    setState(undefined);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void keepQuietly(), REST);
  };

  const leaving = (go: () => void) => () => {
    speech.leave();
    go();
  };

  return (
    <Step<Spoken>
      title={texts.title}
      fields={FIELDS}
      wrongs={Object.fromEntries(FIELDS.map((field) => [field, texts.wrong.other]))}
      question={{
        ...{ ...question, draft: speech.spoken },
        keep: async (changes) => {
          const answer = await speech.keep(changes);
          if (typeof answer !== 'object') return answer;
          refuse(answer.wrong);
          return { wrong: answer.wrong.map(fieldOf) };
        },
        onNext: leaving(question.onNext),
        onBack:
          question.onBack &&
          leaving(() => {
            void keepQuietly();
            question.onBack?.();
          }),
      }}
      read={() => {
        clearTimeout(timer.current);
        const left = speech.left();
        const wrong = check(left);
        return wrong.length > 0 ? { wrong: wrong.map(fieldOf) } : left;
      }}
      below={state && <p>{texts[state]}</p>}
    >
      {() => (
        <>
          <p>{texts.about}</p>
          {parts.length === 0 && <p>{texts.waiting}</p>}
          {parts.length > 0 && <p>{texts.how}</p>}
          {muted.some(({ moments }) => moments.length > 0) && <p>{texts.muted}</p>}
          {parts.map(({ file, name }) => {
            const field = (text: string) => (
              <Lines
                name={fieldOf(file)}
                label={parts.length > 1 ? filled(texts.of, { part: name }) : texts.label}
                error={mistakes[file]}
                text={text}
                second={now?.file === file ? now.second : undefined}
                texts={texts}
                onType={(typed) => {
                  type(file, typed);
                }}
                onAgain={(second) => {
                  onListen({ file, second });
                }}
              />
            );
            return (
              <Once
                key={file}
                known={speech.spoken[file] ?? (speech.has(file) ? undefined : '')}
                path={path.replace('{file}', file)}
                texts={texts}
              >
                {field}
              </Once>
            );
          })}
        </>
      )}
    </Step>
  );
}

interface Before {
  readonly path: string;
  readonly texts: WrittenTexts;
  readonly children: (text: string) => ReactNode;
}

/** What was known when the field came stays so. Otherwise it would start afresh under the fingers of who is writing. */
function Once({ known, ...before }: Before & { readonly known: string | undefined }) {
  const [text] = useState(known);
  return text === undefined ? <Before {...before} /> : before.children(text);
}

/** Asks for what has been written down before. */
function Before({ path, texts, children }: Before) {
  const { own, refresh } = useOwn<{ readonly text: string | null }>(path);
  if (own === 'loading') return <Loading label={texts.loading} />;
  if (typeof own !== 'string') return children(own.text ?? '');
  return (
    <>
      <Alert tone="error">{texts.notLoaded}</Alert>
      <TextButton onClick={refresh}>{texts.retry}</TextButton>
    </>
  );
}

/** The words of one file, and what helps to write them down. */
function Lines({
  name,
  label,
  error,
  text,
  second,
  texts,
  onType,
  onAgain,
}: {
  readonly name: string;
  readonly label: string;
  readonly error: string | undefined;
  /** What is in the field at first. */
  readonly text: string;
  /** Where the player is, if it plays this file. */
  readonly second: number | undefined;
  readonly texts: WrittenTexts;
  readonly onType: (text: string) => void;
  readonly onAgain: (second: number) => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  /** Before that, the browser would write at the very beginning. */
  const hasBeenThere = useRef(false);
  const [isEmpty, setEmpty] = useState(text === '');
  const [brought, setBrought] = useState<'brought' | 'noText'>();

  function change(change: (area: HTMLTextAreaElement) => void) {
    const area = field.current;
    if (!area) return;
    if (!hasBeenThere.current) area.setSelectionRange(area.value.length, area.value.length);
    change(area);
    area.focus();
    setEmpty(area.value === '');
    onType(area.value);
  }
  async function bring(file: File) {
    const speech = speechIn(await file.arrayBuffer());
    setBrought(speech === '' ? 'noText' : 'brought');
    if (speech === '') return;
    change((area) => {
      area.value = speech;
    });
  }

  return (
    <div className={css['written']}>
      <TextArea
        ref={field}
        {...{ name, label, error }}
        defaultValue={text}
        maxLength={MOST_SPOKEN}
        autoComplete="off"
        onFocus={() => {
          hasBeenThere.current = true;
        }}
        onChange={({ currentTarget }) => {
          setEmpty(currentTarget.value === '');
          onType(currentTarget.value);
        }}
      />
      {second !== undefined && (
        <>
          <TextButton
            onClick={() => {
              change((area) => {
                putTime(area, second);
              });
            }}
          >
            {filled(texts.time, { place: clockOf(second) })}
          </TextButton>
          <TextButton
            onClick={() => {
              onAgain(Math.max(0, second - ONCE_MORE));
            }}
          >
            {texts.again}
          </TextButton>
        </>
      )}
      {isEmpty && (
        <FileField
          label={texts.file}
          hint={texts.fileHint}
          accept=".srt,.vtt,.txt,text/plain"
          onChange={({ currentTarget }) => {
            const file = currentTarget.files?.[0];
            if (file) void bring(file);
          }}
        />
      )}
      {brought && <Alert>{texts[brought]}</Alert>}
    </div>
  );
}
