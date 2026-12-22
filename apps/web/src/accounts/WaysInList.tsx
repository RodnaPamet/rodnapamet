'use client';

import type { ContactKind, OwnAccount } from '@rodnapamet/contracts';
import { Alert, Dialog, Facts, Notice, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ask } from '../forms/ask.ts';
import { AccountForm } from './AccountForm.tsx';
import { CodeForm } from './CodeForm.tsx';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { signOutHere } from './sign-out.ts';

type Way = ContactKind | 'password';
const WAYS = ['email', 'phone', 'password'] as const satisfies readonly Way[];

type Text =
  | MissingText
  | 'none'
  | 'chosen'
  | 'needsEmail'
  | 'change'
  | 'add'
  | 'remove'
  | 'close'
  | 'signInAgain'
  | 'signInAgainHow'
  | 'failed';

interface ContactNotes {
  readonly how: string;
  /** What we tell the one before, if there is one. */
  readonly old: string;
  readonly done: string;
  readonly removeTitle: string;
  readonly removeHow: string;
  readonly removed: string;
}

export interface WaysInProps {
  readonly paths: Readonly<Record<'account' | 'remove' | 'session', string>>;
  /** Where one signs in. */
  readonly doors: Readonly<Record<'home' | ContactKind, string>>;
  readonly labels: Readonly<Record<Way, string>>;
  /** Everything for the forms but what only a browser can add. */
  readonly forms: Readonly<
    Record<ContactKind, Omit<ComponentProps<typeof CodeForm>, 'children' | 'onEnd'>>
  > & { readonly password: Omit<ComponentProps<typeof AccountForm>, 'children' | 'onEnd'> };
  readonly notes: Readonly<Record<ContactKind, ContactNotes>> & {
    readonly password: Pick<ContactNotes, 'how' | 'done'>;
  };
  readonly texts: Readonly<Record<Text, string>>;
  /** Stands above the list, and only if somebody is signed in. */
  readonly children: ReactNode;
}

/** What somebody has begun to do. */
type Task =
  | { readonly does: 'change'; readonly way: Way }
  | { readonly does: 'remove'; readonly way: ContactKind };

/** With what a member signs in. After a fresh sign-in all of it can be changed here. */
export function WaysInList(props: WaysInProps) {
  const { paths, doors, labels, notes, texts, children } = props;
  const { own, setOwn, refresh } = useOwn<OwnAccount>(paths.account);
  const [task, setTask] = useState<Task>();
  const [news, setNews] = useState<string>();
  const place = useRef<HTMLDivElement>(null);

  if (typeof own === 'string') {
    const again = () => {
      setOwn('loading');
      refresh();
    };
    return (
      <NotThere reason={own} home={doors.home} onAgain={again} texts={texts}>
        {children}
      </NotThere>
    );
  }

  /** Closes the dialog and shows how things are now. Without news somebody has to sign in again. */
  const end = (words?: string) => {
    flushSync(() => {
      setTask(undefined);
    });
    // The button that opened it may go away now, and the focus would go with it.
    place.current?.focus();
    setNews(words);
    refresh();
  };

  const signInAgain = async () => {
    const door = own.email === null ? doors.phone : doors.email;
    if (!(await signOutHere(paths.session, door))) setNews(texts.failed);
  };

  const isFresh = own.canChangeUntil !== null;
  const hasBoth = own.email !== null && own.phone !== null;
  const button = (words: string, next: Task) => (
    <TextButton
      aria-label={`${words}: ${labels[next.way]}`}
      onClick={() => {
        setNews(undefined);
        setTask(next);
      }}
    >
      {words}
    </TextButton>
  );

  return (
    <div ref={place} tabIndex={-1}>
      {children}
      <Facts
        facts={WAYS.map((way) => {
          const has = way === 'password' ? own.hasPassword : own[way] !== null;
          const isPossible = way !== 'password' || own.email !== null;
          const value = way === 'password' ? texts.chosen : own[way];
          return {
            name: labels[way],
            value: (
              <>
                <div>{has ? value : isPossible ? texts.none : texts.needsEmail}</div>
                {isFresh &&
                  isPossible &&
                  button(has ? texts.change : texts.add, { does: 'change', way })}
                {isFresh && hasBoth && way !== 'password' && (
                  <> {button(texts.remove, { does: 'remove', way })}</>
                )}
              </>
            ),
          };
        })}
      />
      {!isFresh && (
        <>
          <p>{texts.signInAgainHow}</p>
          <RibbonButton onClick={() => void signInAgain()}>{texts.signInAgain}</RibbonButton>
        </>
      )}
      {task && (
        <Dialog
          title={
            task.does === 'remove' ? notes[task.way].removeTitle : props.forms[task.way].texts.title
          }
          closeLabel={texts.close}
          open
          onClose={() => {
            setTask(undefined);
          }}
        >
          {task.does === 'remove' ? (
            <Removal
              path={paths.remove.replace('{kind}', task.way)}
              how={notes[task.way].removeHow}
              done={notes[task.way].removed}
              texts={texts}
              onEnd={end}
            />
          ) : (
            <Change {...props} way={task.way} own={own} onEnd={end} />
          )}
        </Dialog>
      )}
      <Notice>{news}</Notice>
    </div>
  );
}

function Change({
  way,
  own,
  forms,
  notes,
  onEnd,
}: Pick<WaysInProps, 'forms' | 'notes'> & {
  readonly way: Way;
  readonly own: OwnAccount;
  readonly onEnd: (news?: string) => void;
}) {
  const { how, done } = notes[way];
  const over = (reason: 'done' | 'notYou') => {
    onEnd(reason === 'done' ? done : undefined);
  };
  if (way === 'password') {
    return (
      <AccountForm {...forms.password} onEnd={over}>
        <p>{how}</p>
      </AccountForm>
    );
  }
  return (
    <CodeForm {...forms[way]} onEnd={over}>
      <p>{how}</p>
      {own[way] !== null && <p>{notes[way].old}</p>}
    </CodeForm>
  );
}

function Removal({
  path,
  how,
  done,
  texts,
  onEnd,
}: {
  readonly path: string;
  readonly how: string;
  readonly done: string;
  readonly texts: Readonly<Record<'remove' | 'failed', string>>;
  readonly onEnd: (news?: string) => void;
}) {
  const [hasFailed, setHasFailed] = useState(false);
  const remove = async () => {
    setHasFailed(false);
    const { outcome } = await ask('DELETE', path);
    if (outcome === 'done') onEnd(done);
    else if (outcome === 'notYou') onEnd();
    else setHasFailed(true);
  };
  return (
    <>
      <p>{how}</p>
      {hasFailed && <Alert tone="error">{texts.failed}</Alert>}
      <RibbonButton onClick={() => void remove()}>{texts.remove}</RibbonButton>
    </>
  );
}
