'use client';

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { FullScreen } from './FullScreen.tsx';
import css from './Reader.module.css';

export interface ReaderWords {
  readonly close: string;
  readonly back: string;
  readonly on: string;
  readonly closer: string;
  readonly farther: string;
}

/** For something with many pages. */
export interface BookWords {
  /** Names the field for the number of the page. */
  readonly page: string;
  /** Follows it, such as "от 120". */
  readonly of: string;
  readonly two: string;
  readonly text: string;
}

export interface ReaderPage {
  /** What it shows, or where it lies: "Страница 3 от 120". */
  readonly name: string;
  /** Its width by its height. */
  readonly ratio: number;
}

/** How many times larger than the screen allows. */
const CLOSER = [1, 2.2, 3.5];

/**
 * Pictures or the pages of a book on the whole screen. One turns them, looks closer and moves about, with a mouse,
 * a finger or the keyboard.
 */
export function Reader({
  title,
  count,
  at,
  onTurn,
  pageAt,
  picture,
  words,
  book,
  text,
  children,
}: {
  readonly title: string;
  readonly count: number;
  /** The page that is open, counted from 1, or nothing. */
  readonly at: number | undefined;
  readonly onTurn: (page: number | undefined) => void;
  readonly pageAt: (page: number) => ReaderPage;
  /** "isClose" when somebody wants to see more than the screen shows. */
  readonly picture: (page: number, isClose: boolean) => ReactNode;
  readonly words: ReaderWords;
  readonly book?: BookWords | undefined;
  /** What stands on a page, for those who would rather hear it or read it in larger letters. */
  readonly text?: ((page: number) => ReactNode) | undefined;
  /** More that one can do with the page. */
  readonly children?: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const closerButton = useRef<HTMLButtonElement>(null);
  /** The point in the middle of the screen, as a part of the whole. */
  const middle = useRef({ x: 0.5, y: 0.5 });
  const [level, setLevel] = useState(0);
  const [isDouble, setIsDouble] = useState(false);
  const [isText, setIsText] = useState(false);

  const shown = at === undefined ? [] : side(at, count, isDouble && !isText);
  const [first = 1] = shown;
  const last = shown.at(-1) ?? 1;
  const name = shown.map((page) => pageAt(page).name).join(', ');
  const canGoBack = first > 1;
  const canGoOn = last < count;

  useLayoutEffect(() => {
    const { current } = stage;
    if (!current) return;
    const { x, y } = middle.current;
    current.scrollLeft = x * current.scrollWidth - current.clientWidth / 2;
    current.scrollTop = isText ? 0 : y * current.scrollHeight - current.clientHeight / 2;
  }, [level, first, isText]);

  const turnTo = (page: number) => {
    middle.current = { x: 0.5, y: 0.5 };
    setLevel(0);
    onTurn(Math.min(count, Math.max(1, page)));
  };
  const back = () => {
    if (canGoBack) turnTo(first - 1);
  };
  const on = () => {
    if (canGoOn) turnTo(last + 1);
  };
  const lookFrom = (next: number) => {
    const { current } = stage;
    if (current && level > 0) {
      middle.current = {
        x: (current.scrollLeft + current.clientWidth / 2) / current.scrollWidth,
        y: (current.scrollTop + current.clientHeight / 2) / current.scrollHeight,
      };
    }
    // The button that was pressed is gone in a moment.
    if (next === 0) closerButton.current?.focus();
    setLevel(next);
  };
  const onKeyDown = ({ key }: KeyboardEvent) => {
    // A picture that is larger than the screen needs the arrows itself.
    if (level > 0) return;
    if (key === 'ArrowLeft') back();
    if (key === 'ArrowRight') on();
  };

  return (
    <FullScreen
      title={title}
      closeLabel={words.close}
      open={at !== undefined}
      onClose={() => {
        setLevel(0);
        onTurn(undefined);
      }}
    >
      <div
        ref={stage}
        className={`${css['stage']} ${level > 0 || isText ? css['moves'] : ''}`}
        role="group"
        aria-label={name}
        tabIndex={0}
        onKeyDown={onKeyDown}
        {...(level > 0 && dragging)}
      >
        {isText && at !== undefined ? (
          <div className={css['text']}>{text?.(at)}</div>
        ) : (
          <div
            className={css['sheet']}
            style={
              { '--closer': CLOSER[level], '--side': Math.max(1, shown.length) } as CSSProperties
            }
          >
            {shown.map((page) => (
              <span key={page} style={{ '--ratio': pageAt(page).ratio } as CSSProperties}>
                {picture(page, level > 0)}
              </span>
            ))}
          </div>
        )}
      </div>
      <div className={css['below']}>
        {count > 1 && (
          <p role="status" className={book ? css['said'] : ''}>
            {name}
          </p>
        )}
        <div className={css['tools']}>
          {count > 1 && (
            <button type="button" aria-disabled={!canGoBack} onClick={back}>
              {words.back}
            </button>
          )}
          {book && count > 1 && <PageField at={first} words={book} onGo={turnTo} />}
          {count > 1 && (
            <button type="button" aria-disabled={!canGoOn} onClick={on}>
              {words.on}
            </button>
          )}
          {!isText && (
            <button
              ref={closerButton}
              type="button"
              aria-disabled={level === CLOSER.length - 1}
              onClick={() => {
                lookFrom(Math.min(level + 1, CLOSER.length - 1));
              }}
            >
              {words.closer}
            </button>
          )}
          {level > 0 && (
            <button
              type="button"
              onClick={() => {
                lookFrom(level - 1);
              }}
            >
              {words.farther}
            </button>
          )}
          {book && count > 1 && !isText && (
            <button
              type="button"
              className={css['double']}
              aria-pressed={isDouble}
              onClick={() => {
                setLevel(0);
                setIsDouble(!isDouble);
              }}
            >
              {book.two}
            </button>
          )}
          {book && text && (
            <button
              type="button"
              aria-pressed={isText}
              onClick={() => {
                setLevel(0);
                setIsText(!isText);
              }}
            >
              {book.text}
            </button>
          )}
          {children}
        </div>
      </div>
    </FullScreen>
  );
}

/** The pages that lie open together. The first of a book lies alone on the right, as its cover does. */
function side(at: number, count: number, isDouble: boolean): readonly number[] {
  if (!isDouble || at === 1) return [at];
  const left = at - (at % 2);
  return left < count ? [left, left + 1] : [left];
}

/** A mouse takes hold of the picture. Fingers move it anyway. */
const dragging = {
  onPointerDown: ({ target, currentTarget, pointerId, pointerType, button }) => {
    // The bars at the edges belong to the stage itself.
    if (pointerType !== 'mouse' || button !== 0 || target === currentTarget) return;
    currentTarget.setPointerCapture(pointerId);
  },
  onPointerMove: ({ currentTarget, pointerId, movementX, movementY }) => {
    if (!currentTarget.hasPointerCapture(pointerId)) return;
    currentTarget.scrollLeft -= movementX;
    currentTarget.scrollTop -= movementY;
  },
  onDragStart: (event) => {
    event.preventDefault();
  },
} satisfies {
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
  onDragStart: (event: { preventDefault: () => void }) => void;
};

/** Where one is in a book, and the way to any other page. */
function PageField({
  at,
  words,
  onGo,
}: {
  readonly at: number;
  readonly words: BookWords;
  readonly onGo: (page: number) => void;
}) {
  const [typed, setTyped] = useState<string>();
  const go = () => {
    const page = Number(typed);
    if (Number.isSafeInteger(page) && page > 0 && page !== at) onGo(page);
    setTyped(undefined);
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        go();
      }}
    >
      <input
        aria-label={words.page}
        inputMode="numeric"
        autoComplete="off"
        maxLength={5}
        value={typed ?? at}
        onChange={({ target }) => {
          setTyped(target.value);
        }}
        onBlur={go}
      />
      <span>{words.of}</span>
    </form>
  );
}
