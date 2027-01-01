'use client';

import { Alert, Choices, FileField, FormColumn, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useWorks } from '../forms/hooks.ts';
import { bring, inOrder, type Fate, type Paths, type Together, type What } from './bring.ts';
import css from '../accounts/Devices.module.css';

type Failed = Extract<Fate, { readonly now: 'failed' }>['why'];
type Why =
  Exclude<Failed['outcome'], 'wrong'> | Extract<Failed, { readonly outcome: 'wrong' }>['wrong'];

type GroupTexts = Readonly<
  Record<'label' | 'hint' | 'chosen' | 'send' | 'done' | 'nothing', string>
>;

/** "order" says which file is taken as the first page or part, and which as the last. */
export interface ChooseTexts extends Readonly<Record<'title' | 'order' | 'stop', string>> {
  readonly what: Readonly<Record<'question' | What | 'documentHint' | 'audioHint', string>>;
  readonly photos: GroupTexts;
  readonly pages: GroupTexts;
  /** The rest is said as about pages. */
  readonly recordings: Pick<GroupTexts, 'label' | 'hint'>;
  readonly together: Readonly<Record<'question' | Together | 'each', string>>;
  readonly course: Readonly<Record<'waits' | 'reading' | 'sending' | 'waiting' | 'there', string>>;
  readonly failed: Readonly<Record<Why, string>>;
}

const PICTURES = 'image/*,.heic,.heif';
const WRITTEN = `${PICTURES},.pdf,application/pdf`;
/** Browsers do not know all of them as sounds. */
const SOUNDS = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.opus,.flac,.amr';
const ACCEPTED: Readonly<Record<What, string>> = {
  ...{ photo: PICTURES, document: WRITTEN, book: WRITTEN, audio: SOUNDS },
};

const percentOf = (sent: number, size: number): number =>
  size === 0 ? 0 : Math.floor((sent / size) * 100);

function wordsFor(fate: Fate, { size }: File, texts: ChooseTexts): string {
  if (fate.now === 'waits') return texts.course.waits;
  if (fate.now === 'is there') return texts.course.there;
  if (fate.now === 'failed') {
    return texts.failed[fate.why.outcome === 'wrong' ? fate.why.wrong : fate.why.outcome];
  }
  const { now, sent } = fate.course;
  return filled(texts.course[now], { percent: percentOf(sent, size) });
}

/** Whoever leaves in the middle is asked once more. What has arrived stays either way. */
function useWarning(isOn: boolean) {
  useEffect(() => {
    if (!isOn) return undefined;
    const ask = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', ask);
    return () => {
      window.removeEventListener('beforeunload', ask);
    };
  }, [isOn]);
}

/** The ways in which several files can belong together. The first is the usual one. */
function waysFor(what: What, count: number, words: ChooseTexts['together']) {
  if (what !== 'photo') {
    return [
      what === 'audio'
        ? { value: 'parts', text: words.parts }
        : { value: 'pages', text: words.pages },
      { value: 'separate', text: words.each },
    ];
  }
  const ways = ['separate', 'album', ...(count === 2 ? ['sides' as const] : [])] as const;
  return ways.map((value) => ({ value, text: words[value] }));
}

/** Lets a member choose photographs, the pages of something written or the recording of a talk, and brings them. */
export function Choose({
  paths,
  settlement,
  texts,
  guide,
  onBrought,
}: {
  readonly paths: Paths;
  /** The place to which they go, if it is known already. */
  readonly settlement: string | undefined;
  readonly texts: ChooseTexts;
  /** For whoever has not recorded anybody yet. */
  readonly guide: ReactNode;
  /** Some of them are there. */
  readonly onBrought: () => void;
}) {
  const works = useWorks();
  const [what, setWhat] = useState<What>('photo');
  const [chosen, setChosen] = useState<readonly File[]>([]);
  const [fates, setFates] = useState<readonly Fate[]>([]);
  const [now, setNow] = useState<'choosing' | 'sending' | 'done' | 'nothing'>('choosing');
  const stop = useRef<AbortController>(null);
  const files = inOrder(chosen, what);
  const words = {
    ...(what === 'photo' ? texts.photos : texts.pages),
    ...(what === 'audio' && texts.recordings),
  };
  useWarning(now === 'sending');
  // Whoever goes to another page of ours stops it as well. The next visit goes on from there.
  useEffect(() => () => stop.current?.abort(), []);

  async function send(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const answers = new FormData(event.currentTarget);
    const together = (answers.get('together') as Together | null) ?? 'separate';
    setFates(files.map(() => ({ now: 'waits' })));
    setNow('sending');
    stop.current = new AbortController();
    const items = await bring(
      files,
      { what, together },
      {
        ...{ paths, settlement, signal: stop.current.signal },
        onFate: (place, fate) => {
          setFates((before) => before.map((one, at) => (at === place ? fate : one)));
        },
      },
    );
    setNow(items.length > 0 ? 'done' : 'nothing');
    if (items.length > 0) onBrought();
  }

  /** With other files, or another word for the same ones, everything begins again. */
  const begin = () => {
    setFates([]);
    setNow('choosing');
  };

  const isSending = now === 'sending';
  const [first, last] = [files.at(0), files.at(-1)];
  const ways = waysFor(what, files.length, texts.together);
  return (
    <>
      <FormColumn
        aria-label={texts.title}
        onSubmit={(event) => void send(event)}
        onChange={(event) => {
          const answer = new FormData(event.currentTarget).get('what') as What;
          if (answer === what) return;
          setWhat(answer);
          begin();
        }}
      >
        {!isSending && (
          <Choices
            question={texts.what.question}
            name="what"
            options={[
              { value: 'photo', text: texts.what.photo },
              { value: 'document', text: texts.what.document, hint: texts.what.documentHint },
              { value: 'book', text: texts.what.book },
              { value: 'audio', text: texts.what.audio, hint: texts.what.audioHint },
            ]}
            chosen={[what]}
          />
        )}
        {!isSending && what === 'audio' && <p>{guide}</p>}
        <FileField
          label={words.label}
          hint={words.hint}
          name="files"
          accept={ACCEPTED[what]}
          multiple
          disabled={!works || isSending}
          onChange={({ currentTarget }) => {
            setChosen([...(currentTarget.files ?? [])]);
            begin();
          }}
        />
        {first && last && now === 'choosing' && (
          <p role="status">
            {filled(words.chosen, { count: files.length })}
            {what !== 'photo' && first !== last && (
              <>
                <br />
                {filled(texts.order, { first: first.name, last: last.name })}
              </>
            )}
          </p>
        )}
        {files.length > 1 && now === 'choosing' && (
          <Choices
            key={`${what} ${String(ways.length)}`}
            question={texts.together.question}
            name="together"
            options={ways}
            chosen={ways.slice(0, 1).map(({ value }) => value)}
          />
        )}
        {now === 'choosing' && (
          <RibbonButton type="submit" disabled={!works || files.length === 0}>
            {words.send}
          </RibbonButton>
        )}
      </FormColumn>
      {fates.length > 0 && (
        <ul className={css['devices']}>
          {files.map((file, place) => (
            <OneFile
              key={`${String(place)} ${file.name}`}
              file={file}
              fate={fates[place] ?? { now: 'waits' }}
              texts={texts}
            />
          ))}
        </ul>
      )}
      {isSending && <TextButton onClick={() => stop.current?.abort()}>{texts.stop}</TextButton>}
      {now === 'done' && <Done>{words.done}</Done>}
      {now === 'nothing' && <Alert tone="error">{words.nothing}</Alert>}
    </>
  );
}

function OneFile({
  file,
  fate,
  texts,
}: {
  readonly file: File;
  readonly fate: Fate;
  readonly texts: ChooseTexts;
}) {
  return (
    <li>
      <div>
        <b>{file.name}</b>
        <span>{wordsFor(fate, file, texts)}</span>
      </div>
      {fate.now === 'goes' && (
        <progress aria-label={file.name} max={100} value={percentOf(fate.course.sent, file.size)} />
      )}
    </li>
  );
}
