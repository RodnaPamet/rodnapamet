'use client';

import type { ContactKind, OwnAccount, RecoveryCodes as NewCodes } from '@rodnapamet/contracts';
import { Alert, Dialog, Facts, Notice, RibbonButton, TextButton } from '@rodnapamet/ui';
import { useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ask } from '../forms/ask.ts';
import type { Locale } from '../i18n/routing.ts';
import { AccountForm } from './AccountForm.tsx';
import { AddApp, type AddAppTexts } from './AddApp.tsx';
import { CodeForm } from './CodeForm.tsx';
import { NotThere, useOwn, type MissingText } from './own.tsx';
import { RecoveryCodes } from './RecoveryCodes.tsx';
import { signOutHere } from './sign-out.ts';

type Way = ContactKind | 'password';
const WAYS = ['email', 'phone', 'password'] as const satisfies readonly Way[];

type Text =
  | MissingText
  | 'none'
  | 'chosen'
  | 'needsEmail'
  | 'off'
  | 'onSince'
  | 'codesLeft'
  | 'change'
  | 'add'
  | 'remove'
  | 'close'
  | 'signInAgain'
  | 'signInAgainHow'
  | 'failed';

/** One question, and what happens after a yes. */
interface Step {
  readonly title: string;
  readonly how: string;
  readonly button: string;
  readonly done: string;
}

/** What a member can do about the second step. */
type SecondStepTask = 'turnOn' | 'turnOff' | 'renew';

interface ContactNotes {
  readonly how: string;
  /** What we tell the one before, if there is one. */
  readonly old: string;
  readonly done: string;
  readonly remove: Step;
}

export interface WaysInProps {
  readonly paths: Readonly<Record<'account' | 'remove' | 'session' | 'app' | 'codes', string>>;
  /** Where one signs in. */
  readonly doors: Readonly<Record<'home' | ContactKind, string>>;
  readonly language: Locale;
  readonly labels: Readonly<Record<Way | 'secondStep', string>>;
  /** Everything for the forms but what only a browser can add. */
  readonly forms: Readonly<
    Record<ContactKind, Omit<ComponentProps<typeof CodeForm>, 'children' | 'onEnd'>>
  > & { readonly password: Omit<ComponentProps<typeof AccountForm>, 'children' | 'onEnd'> };
  readonly notes: Readonly<Record<ContactKind, ContactNotes>> & {
    readonly password: Pick<ContactNotes, 'how' | 'done'>;
    readonly secondStep: {
      readonly turnOn: Pick<Step, 'title' | 'button'> & { readonly texts: AddAppTexts };
      readonly turnOff: Step;
      /** New codes need no news: they are the news. */
      readonly renew: Omit<Step, 'done'>;
      readonly codes: ComponentProps<typeof RecoveryCodes>['texts'];
    };
  };
  readonly texts: Readonly<Record<Text, string>>;
  /** Stands above the list, and only if somebody is signed in. */
  readonly children: ReactNode;
}

/** What somebody has begun to do. */
type Task =
  | { readonly does: 'change'; readonly way: Way }
  | { readonly does: 'remove'; readonly way: ContactKind }
  | { readonly does: SecondStepTask };

/** With what a member signs in. After a fresh sign-in all of it can be changed here. */
export function WaysInList(props: WaysInProps) {
  const { paths, doors, language, labels, forms, notes, texts, children } = props;
  const { own, setOwn, refresh } = useOwn<OwnAccount>(paths.account);
  const [task, setTask] = useState<Task>();
  const [news, setNews] = useState<string>();
  const [codes, setCodes] = useState<readonly string[]>([]);
  const place = useRef<HTMLDivElement>(null);
  const codesTitle = useRef<HTMLHeadingElement>(null);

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

  /** Closes the dialog and shows how things are now, with the news if there is any. */
  const end = (words?: string, codesNow = codes) => {
    flushSync(() => {
      setTask(undefined);
      setCodes(codesNow);
    });
    // The button that opened it may go away now, and the focus would go with it.
    const hasNewCodes = codesNow !== codes && codesNow.length > 0;
    (hasNewCodes ? codesTitle : place).current?.focus();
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
      aria-label={`${words}: ${labels['way' in next ? next.way : 'secondStep']}`}
      onClick={() => {
        setNews(undefined);
        setTask(next);
      }}
    >
      {words}
    </TextButton>
  );
  const secondStepButton = (does: SecondStepTask) =>
    button(notes.secondStep[does].button, { does });
  const day = new Intl.DateTimeFormat(language, { dateStyle: 'long' });

  return (
    <div ref={place} tabIndex={-1}>
      {children}
      <Facts
        facts={[
          ...WAYS.map((way) => {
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
          }),
          {
            name: labels.secondStep,
            value: own.secondStep ? (
              <>
                <div>
                  {texts.onSince} {day.format(new Date(own.secondStep.since))}
                </div>
                <div>
                  {texts.codesLeft} {own.secondStep.recoveryCodesLeft}
                </div>
                {isFresh && (
                  <>
                    {secondStepButton('renew')} {secondStepButton('turnOff')}
                  </>
                )}
              </>
            ) : (
              <>
                <div>{texts.off}</div>
                {isFresh && secondStepButton('turnOn')}
              </>
            ),
          },
        ]}
      />
      {codes.length > 0 && (
        <RecoveryCodes ref={codesTitle} codes={codes} texts={notes.secondStep.codes} />
      )}
      {!isFresh && (
        <>
          <p>{texts.signInAgainHow}</p>
          <RibbonButton onClick={() => void signInAgain()}>{texts.signInAgain}</RibbonButton>
        </>
      )}
      {task && (
        <Dialog
          title={
            task.does === 'change'
              ? forms[task.way].texts.title
              : task.does === 'remove'
                ? notes[task.way].remove.title
                : notes.secondStep[task.does].title
          }
          closeLabel={texts.close}
          open
          onClose={() => {
            setTask(undefined);
          }}
        >
          <Work {...props} task={task} own={own} onEnd={end} />
        </Dialog>
      )}
      <Notice>{news}</Notice>
    </div>
  );
}

type OnEnd = (news?: string, codes?: readonly string[]) => void;

/** What stands in the dialog while somebody does one of the things. */
function Work({
  task,
  own,
  paths,
  forms,
  notes,
  texts,
  onEnd,
}: Pick<WaysInProps, 'paths' | 'forms' | 'notes' | 'texts'> & {
  readonly task: Task;
  readonly own: OwnAccount;
  readonly onEnd: OnEnd;
}) {
  const { turnOn, turnOff, renew } = notes.secondStep;
  const stale = () => {
    onEnd();
  };
  const sure = { failed: texts.failed, onStale: stale };
  switch (task.does) {
    case 'change':
      return <Change forms={forms} notes={notes} way={task.way} own={own} onEnd={onEnd} />;
    case 'remove': {
      const { remove } = notes[task.way];
      return (
        <Sure
          {...sure}
          {...remove}
          method="DELETE"
          path={paths.remove.replace('{kind}', task.way)}
          onDone={() => {
            onEnd(remove.done);
          }}
        />
      );
    }
    case 'turnOn':
      return (
        <AddApp
          path={paths.app}
          title={turnOn.title}
          texts={turnOn.texts}
          onStale={stale}
          onAdded={({ recoveryCodes }) => {
            onEnd(undefined, recoveryCodes);
          }}
        />
      );
    case 'turnOff':
      return (
        <Sure
          {...sure}
          {...turnOff}
          method="DELETE"
          path={paths.app}
          onDone={() => {
            onEnd(turnOff.done, []);
          }}
        />
      );
    case 'renew':
      return (
        <Sure
          {...sure}
          {...renew}
          method="POST"
          path={paths.codes}
          onDone={(answer) => {
            onEnd(undefined, (answer as NewCodes).recoveryCodes);
          }}
        />
      );
  }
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

/** Does something after one more question. */
function Sure({
  method,
  path,
  how,
  button,
  failed,
  onDone,
  onStale,
}: Pick<Step, 'how' | 'button'> & {
  readonly method: 'DELETE' | 'POST';
  readonly path: string;
  readonly failed: string;
  readonly onDone: (answer: unknown) => void;
  /** The page shows something that is no longer so. */
  readonly onStale: () => void;
}) {
  const [state, setState] = useState<'asking' | 'sending' | 'failed'>('asking');
  const go = async () => {
    if (state === 'sending') return;
    setState('sending');
    const answer = await ask(method, path);
    if (answer.outcome === 'done') onDone(answer.body);
    else if (answer.outcome === 'notYou' || answer.outcome === 'gone') onStale();
    else setState('failed');
  };
  return (
    <>
      <p>{how}</p>
      {state === 'failed' && <Alert tone="error">{failed}</Alert>}
      <RibbonButton onClick={() => void go()}>{button}</RibbonButton>
    </>
  );
}
