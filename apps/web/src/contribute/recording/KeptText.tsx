'use client';

import type { Answer, openTranscript } from '@rodnapamet/contracts';
import { clockOf } from '@rodnapamet/domain';
import { Alert, Loading, TextButton } from '@rodnapamet/ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useOwn } from '../../accounts/own.tsx';
import { filled } from '../../forms/filled.ts';
import { takeFocus } from '../../forms/focus.ts';
import type { Speech } from './use-speech.ts';
import css from './Written.module.css';

type Words =
  | ('loading' | 'notLoaded' | 'retry' | 'begin' | 'about' | 'going' | 'meanwhile' | 'stop')
  | ('notDone' | 'done' | 'nothing');

/** What a program writes down of a recording, and what comes before its text is there. */
export type KeptTexts = Readonly<Record<Words, string>>;

interface Props {
  /** The number of the file, and how long it is. */
  readonly file: string;
  readonly seconds: number;
  readonly path: string;
  /** What the field is called. */
  readonly label: string;
  readonly speech: Speech;
  readonly texts: KeptTexts;
  /** Shows the field with the text. "program" belongs under it while it is empty. */
  readonly children: (text: string, program: ReactNode) => ReactNode;
}

/** So often we look how far the program is. */
const LOOK = 15_000;

/**
 * What has been written down of one file before. What was known when its field came stays so, otherwise it would start
 * afresh under the fingers of who is writing. Only a program that begins or ends changes it.
 */
export function KeptText(props: Props) {
  const { file, speech, texts } = props;
  const [text, setText] = useState(() => speech.known(file));
  const [isBusy, setBusy] = useState(false);
  const [hasFailed, setFailed] = useState(false);
  const place = useRef<HTMLDivElement>(null);

  async function tell(method: 'POST' | 'DELETE', onDone?: () => void) {
    setBusy(true);
    const isDone = await speech.tellProgram(method, file);
    setBusy(false);
    setFailed(!isDone);
    if (!isDone) return;
    setText(undefined);
    onDone?.();
    // The button is gone.
    takeFocus(place.current);
  }
  const failure = hasFailed && <Alert tone="error">{texts.notDone}</Alert>;
  const program = (onDone?: () => void) =>
    speech.hasProgram && (
      <>
        <TextButton disabled={isBusy} onClick={() => void tell('POST', onDone)}>
          {texts.begin}
        </TextButton>
        <p>{texts.about}</p>
        {failure}
      </>
    );

  return (
    <div ref={place} className={css['written']} tabIndex={-1}>
      {text === undefined ? (
        <Before
          {...props}
          program={program}
          stop={(onDone) => (
            <>
              <TextButton disabled={isBusy} onClick={() => void tell('DELETE', onDone)}>
                {texts.stop}
              </TextButton>
              {failure}
            </>
          )}
        />
      ) : (
        props.children(text, program())
      )}
    </div>
  );
}

/** Asks for what has been written down before, and waits for a program that is at it. */
function Before({
  file,
  seconds,
  path,
  label,
  speech: { learn },
  texts,
  program,
  stop,
  children,
}: Props & Readonly<Record<'program' | 'stop', (onDone: () => void) => ReactNode>>) {
  const { own, refresh } = useOwn<Answer<typeof openTranscript>>(path);
  const isKnown = typeof own !== 'string';
  const isThere = isKnown && own.text !== null;
  const isGoing = isKnown && own.heardUntil !== null && own.heardUntil < seconds;
  useEffect(() => {
    if (isKnown) learn(file, isThere);
  }, [isKnown, learn, file, isThere]);
  useEffect(() => {
    if (!isGoing) return;
    const timer = setInterval(refresh, LOOK);
    return () => {
      clearInterval(timer);
    };
  }, [isGoing, refresh]);

  if (own === 'loading') return <Loading label={texts.loading} />;
  if (typeof own === 'string') {
    return (
      <>
        <Alert tone="error">{texts.notLoaded}</Alert>
        <TextButton onClick={refresh}>{texts.retry}</TextButton>
      </>
    );
  }
  const { text, heardUntil } = own;
  if (isGoing) {
    const going = filled(texts.going, { heard: clockOf(heardUntil ?? 0), all: clockOf(seconds) });
    return (
      <>
        <p>{label}</p>
        <p>{going}</p>
        <progress aria-label={going} max={seconds} value={heardUntil ?? 0} />
        <p>{texts.meanwhile}</p>
        {stop(refresh)}
      </>
    );
  }
  return (
    <>
      {heardUntil !== null && <Alert>{text === null ? texts.nothing : texts.done}</Alert>}
      {children(text ?? '', program(refresh))}
    </>
  );
}
