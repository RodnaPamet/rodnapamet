import { type ReactNode, useEffect, useRef } from 'react';
import css from './Player.module.css';

/** A line of what is said in a recording. */
export interface LineToRead {
  readonly text: string;
  /** The way to the place where it is said. A line that does not tell when has none. */
  readonly way?: { readonly href: string; readonly at: string; readonly name: string };
}

const MOVES = ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '];

/**
 * What is said in a recording, to read while one listens: the line that is heard is marked and stays in the middle.
 * Whoever moves the text with a hand reads in peace, so onMove() shall turn "follows" off.
 */
export function Spoken({
  label,
  language,
  lines,
  now,
  follows,
  onMove,
  onChoose,
}: {
  readonly label: string;
  readonly language: string | undefined;
  readonly lines: readonly LineToRead[];
  /** The place of the line that is heard. */
  readonly now: number | undefined;
  readonly follows: boolean;
  readonly onMove: () => void;
  /** Somebody wants to hear the line at this place. */
  readonly onChoose: (place: number) => void;
}): ReactNode {
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const window = box.current;
    const line = now === undefined ? undefined : window?.children[now];
    if (!follows || !window || !(line instanceof HTMLElement)) return;
    window.scrollTop = line.offsetTop - (window.clientHeight - line.offsetHeight) / 2;
  }, [follows, now, lines]);

  return (
    // Without a stop here, whoever has no mouse could not move it.
    <div
      ref={box}
      className={css['spoken']}
      role="region"
      aria-label={label}
      tabIndex={0}
      onWheel={onMove}
      onTouchMove={onMove}
      onPointerDown={({ target, currentTarget }) => {
        // On the bar at its side.
        if (target === currentTarget) onMove();
      }}
      onKeyDown={({ key }) => {
        if (MOVES.includes(key)) onMove();
      }}
    >
      {lines.map(({ text, way }, place) => (
        <p key={place} aria-current={place === now ? 'true' : undefined}>
          {way && (
            <a
              href={way.href}
              aria-label={way.name}
              onFocus={onMove}
              onClick={(event) => {
                // It is a real link, so that somebody can copy it or open it beside this page.
                if (event.ctrlKey || event.metaKey || event.shiftKey) return;
                event.preventDefault();
                onChoose(place);
              }}
            >
              {way.at}
            </a>
          )}
          <span lang={language}>{text}</span>
        </p>
      ))}
    </div>
  );
}
