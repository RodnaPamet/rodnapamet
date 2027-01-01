import {
  clockOf,
  NOT_HEARD,
  pageHeardAt,
  pagesOfSounds,
  type PageOfSounds,
  spokenLines,
} from '@rodnapamet/domain';
import { type Moment, type PlayerPart, Spoken, TextButton } from '@rodnapamet/ui';
import type { CSSProperties } from 'react';
import { filled } from '../forms/filled.ts';
import { isHeardBy, wayTo } from './moment.ts';
import { NotHere, type NotHereTexts } from './NotHere.tsx';
import { usePageText } from './use-page-text.ts';

export type ReadAlongTexts = NotHereTexts &
  Readonly<
    Record<
      | 'show'
      | 'hide'
      | 'label'
      | 'from'
      | 'within'
      | 'withinPart'
      | 'follow'
      | 'before'
      | 'after'
      | 'writtenBy'
      | 'programBy'
      | 'checkedBy'
      | 'notHeard'
      | 'correct'
      | 'empty',
      string
    >
  >;

/** What somebody reads of a recording: nothing, always what is heard, or the page at a place that they have chosen. */
export type Reads = 'nothing' | 'along' | number;

const WAYS: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  justifyContent: 'space-between',
  gap: '0 24px',
};

interface OfRecording {
  /** Of the recording on our server. */
  readonly address: string;
  /** The page on which a text is corrected. Behind it stands the number of the page. */
  readonly toCorrect: string;
  /** In which language they speak. */
  readonly language: string | undefined;
  readonly parts: readonly PlayerPart[];
  readonly heard: Moment;
  readonly reads: Reads;
  readonly onRead: (reads: Reads) => void;
  /** Somebody wants to hear it from there. */
  readonly onChoose: (moment: Moment) => void;
  readonly words: ReadAlongTexts;
}

/** What is said in a recording, ten minutes at a time. It turns its pages by itself while somebody listens. */
export function ReadAlong(props: OfRecording) {
  const { parts, heard, reads, onRead, words } = props;
  const pages = pagesOfSounds(parts.map(({ seconds }) => seconds));
  const heardAt = pageHeardAt(pages, heard);
  const at = typeof reads === 'number' ? reads : heardAt;
  const page = pages[at];
  const isOpen = reads !== 'nothing';

  return (
    <>
      <p>
        <TextButton
          aria-expanded={isOpen}
          onClick={() => {
            onRead(isOpen ? 'nothing' : 'along');
          }}
        >
          {isOpen ? words.hide : words.show}
        </TextButton>
      </p>
      {isOpen && page && (
        <>
          <OnePage key={at} {...props} {...{ at, page }} isHeard={at === heardAt} />
          <div style={WAYS}>
            {at > 0 && (
              <TextButton
                onClick={() => {
                  onRead(at - 1);
                }}
              >
                {words.before}
              </TextButton>
            )}
            {reads !== 'along' && (
              <TextButton
                onClick={() => {
                  onRead('along');
                }}
              >
                {words.follow}
              </TextButton>
            )}
            {at < pages.length - 1 && (
              <TextButton
                onClick={() => {
                  onRead(at + 1);
                }}
              >
                {words.after}
              </TextButton>
            )}
          </div>
        </>
      )}
    </>
  );
}

function OnePage({
  address,
  toCorrect,
  language,
  parts,
  heard,
  reads,
  onRead,
  onChoose,
  words,
  at,
  page: { part, from, to },
  isHeard,
}: OfRecording & {
  readonly at: number;
  readonly page: PageOfSounds;
  /** Whether this is the page at which the recording is. */
  readonly isHeard: boolean;
}) {
  const number = String(at + 1);
  const { found, again } = usePageText(`${address}/pages/${number}/text`);
  const { name = '', seconds = 0 } = parts[part] ?? {};
  const title = (
    <p>
      {filled(parts.length > 1 ? words.withinPart : words.within, {
        ...{ part: name, from: clockOf(from), to: clockOf(Math.min(to, seconds)) },
      })}
    </p>
  );

  if (!found || found === 'failed') {
    return (
      <>
        {title}
        <NotHere hasFailed={found === 'failed'} {...{ again, words }} />
      </>
    );
  }
  const { text, isChecked, isByProgram } = found;
  const correct = <a href={`${toCorrect}/${number}`}>{words.correct}</a>;
  if (!text) {
    return (
      <>
        {title}
        <p>
          {words.empty} {text === '' && correct}
        </p>
      </>
    );
  }
  const lines = spokenLines(text, from, to);
  const now = lines.findLastIndex(
    ({ second }) => second !== null && isHeard && isHeardBy({ part, second }, heard),
  );
  return (
    <>
      {title}
      <Spoken
        label={words.label}
        language={language}
        lines={lines.map(({ second, text }) => {
          if (second === null) return { text };
          const time = clockOf(second);
          const name = filled(words.from, { time });
          return { text, way: { href: wayTo({ part, second }), at: time, name } };
        })}
        now={now === -1 ? undefined : now}
        follows={reads === 'along'}
        onMove={() => {
          onRead(at);
        }}
        onChoose={(place) => {
          const second = lines[place]?.second ?? from;
          onRead('along');
          onChoose({ part, second });
        }}
      />
      <p>
        {isChecked ? words.checkedBy : isByProgram ? words.programBy : words.writtenBy}
        {text.includes(NOT_HEARD) && ` ${words.notHeard}`} {correct}
      </p>
    </>
  );
}
