'use client';

import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import form from './Form.module.css';
import css from './SearchField.module.css';

export interface FoundOption {
  readonly id: string;
  readonly name: string;
  /** What tells it apart from others of the same name. */
  readonly about: string;
}

/**
 * A box to type into, with what was found below it. The page looks for the answers and says in
 * "status" how many there are. The focus never leaves the box: the arrows walk through the list,
 * Enter takes what is marked or else the first, Escape closes the list and then empties the box.
 */
export function SearchField({
  label,
  hint,
  error,
  name,
  listLabel,
  disabled = false,
  isWaiting = false,
  maxLength,
  typed,
  onType,
  options,
  status,
  onPick,
}: {
  readonly label: string;
  readonly hint?: string | undefined;
  /** What is wrong with what somebody chose, in a form. */
  readonly error?: string | undefined;
  /** A form finds the box by it. What it sends under this name is only what was typed. */
  readonly name?: string | undefined;
  readonly listLabel: string;
  readonly disabled?: boolean;
  /** The options belong to what was typed before, so Enter takes only one that is marked. */
  readonly isWaiting?: boolean;
  readonly maxLength?: number | undefined;
  readonly typed: string;
  readonly onType: (typed: string) => void;
  readonly options: readonly FoundOption[];
  readonly status: string;
  readonly onPick: (id: string) => void;
}) {
  const id = useId();
  const [isClosed, close] = useState(false);
  const [marked, mark] = useState<string | null>(null);
  const markedItem = useRef<HTMLLIElement>(null);
  const isOpen = !isClosed && options.length > 0;
  const at = isOpen ? options.findIndex((option) => option.id === marked) : -1;

  useEffect(() => {
    if (at !== -1) markedItem.current?.scrollIntoView({ block: 'nearest' });
  }, [at]);

  const type = (text: string) => {
    close(false);
    mark(null);
    onType(text);
  };
  const pick = (option: FoundOption | undefined) => {
    if (!option) return;
    close(true);
    onPick(option.id);
  };
  const walk = (to: number) => {
    close(false);
    mark(options.at(to % options.length)?.id ?? null);
  };

  const describedBy = [hint && `${id}hint`, error && `${id}error`].filter(Boolean).join(' ');
  const KEYS: Readonly<Record<string, () => void>> = {
    ArrowDown: () => {
      walk(at + 1);
    },
    ArrowUp: () => {
      walk(Math.max(at, 0) - 1);
    },
    Enter: () => {
      if (isOpen) pick(isWaiting ? options[at] : options[Math.max(at, 0)]);
    },
    Escape: () => {
      if (isOpen) close(true);
      else type('');
    },
  };
  const press = (event: KeyboardEvent) => {
    const act = KEYS[event.key];
    // While letters are put together, as on a Japanese keyboard, the keys belong to them.
    if (!act || event.nativeEvent.isComposing) return;
    event.preventDefault();
    act();
  };

  return (
    <div className={`${String(form['field'])} ${String(css['search'])}`}>
      <label htmlFor={`${id}box`}>{label}</label>
      <input
        id={`${id}box`}
        name={name}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isOpen}
        aria-controls={`${id}list`}
        aria-activedescendant={at === -1 ? undefined : `${id}${String(at)}`}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        disabled={disabled}
        maxLength={maxLength}
        value={typed}
        onChange={(event) => {
          type(event.target.value);
        }}
        onKeyDown={press}
        onFocus={() => {
          close(false);
        }}
        onBlur={() => {
          close(true);
        }}
      />
      {hint && <p id={`${id}hint`}>{hint}</p>}
      {error && (
        <p id={`${id}error`} className={form['error']}>
          {error}
        </p>
      )}
      <p role="status">{status}</p>
      <ul id={`${id}list`} role="listbox" aria-label={listLabel} hidden={!isOpen}>
        {options.map((option, index) => (
          <li
            key={option.id}
            id={`${id}${String(index)}`}
            ref={index === at ? markedItem : undefined}
            role="option"
            aria-selected={index === at}
            // The box keeps the focus, otherwise the list would close before the click arrives.
            onPointerDown={(event) => {
              event.preventDefault();
            }}
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              pick(option);
            }}
          >
            <b>{option.name}</b> <span>{option.about}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
