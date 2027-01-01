'use client';

import { Alert, Choices, FileField, FormColumn, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { Done } from '../forms/Done.tsx';
import { filled } from '../forms/filled.ts';
import { useWorks } from '../forms/hooks.ts';
import { bring, type Fate, type Paths, type Together } from './bring.ts';
import css from '../accounts/Devices.module.css';

type Failed = Extract<Fate, { readonly now: 'failed' }>['why'];
type Why =
  Exclude<Failed['outcome'], 'wrong'> | Extract<Failed, { readonly outcome: 'wrong' }>['wrong'];

export interface ChooseTexts extends Readonly<
  Record<'title' | 'label' | 'hint' | 'chosen' | 'send' | 'stop' | 'done' | 'nothing', string>
> {
  readonly together: Readonly<Record<'question' | Together, string>>;
  readonly course: Readonly<Record<'waits' | 'reading' | 'sending' | 'waiting' | 'there', string>>;
  readonly failed: Readonly<Record<Why, string>>;
}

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

/** Lets a member choose photographs, says how they belong together, and brings them. */
export function Choose({
  paths,
  settlement,
  texts,
  onBrought,
}: {
  readonly paths: Paths;
  /** The place to which they go, if it is known already. */
  readonly settlement: string | undefined;
  readonly texts: ChooseTexts;
  /** Some of them are there. */
  readonly onBrought: () => void;
}) {
  const works = useWorks();
  const [files, setFiles] = useState<readonly File[]>([]);
  const [fates, setFates] = useState<readonly Fate[]>([]);
  const [now, setNow] = useState<'choosing' | 'sending' | 'done' | 'nothing'>('choosing');
  const stop = useRef<AbortController>(null);
  useWarning(now === 'sending');
  // Whoever goes to another page of ours stops it as well. The next visit goes on from there.
  useEffect(() => () => stop.current?.abort(), []);

  async function send(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const together = new FormData(event.currentTarget).get('together') as Together | null;
    setFates(files.map(() => ({ now: 'waits' })));
    setNow('sending');
    stop.current = new AbortController();
    const items = await bring(files, together ?? 'separate', {
      ...{ paths, settlement, signal: stop.current.signal },
      onFate: (place, fate) => {
        setFates((before) => before.map((one, at) => (at === place ? fate : one)));
      },
    });
    setNow(items.length > 0 ? 'done' : 'nothing');
    if (items.length > 0) onBrought();
  }

  const isSending = now === 'sending';
  const options = (
    ['separate', 'album', ...(files.length === 2 ? ['sides' as const] : [])] as const
  ).map((value) => ({ value, text: texts.together[value] }));
  return (
    <>
      <FormColumn aria-label={texts.title} onSubmit={(event) => void send(event)}>
        <FileField
          label={texts.label}
          hint={texts.hint}
          name="files"
          accept="image/*,.heic,.heif"
          multiple
          disabled={!works || isSending}
          onChange={({ currentTarget }) => {
            setFiles([...(currentTarget.files ?? [])]);
            setFates([]);
            setNow('choosing');
          }}
        />
        {files.length > 0 && now === 'choosing' && (
          <p role="status">{filled(texts.chosen, { count: files.length })}</p>
        )}
        {files.length > 1 && now === 'choosing' && (
          <Choices
            key={files.length === 2 ? 'two' : 'many'}
            question={texts.together.question}
            name="together"
            options={options}
            chosen={['separate']}
          />
        )}
        {now === 'choosing' && (
          <RibbonButton type="submit" disabled={!works || files.length === 0}>
            {texts.send}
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
      {now === 'done' && <Done>{texts.done}</Done>}
      {now === 'nothing' && <Alert tone="error">{texts.nothing}</Alert>}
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
