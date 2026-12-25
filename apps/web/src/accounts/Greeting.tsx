import type { OwnProfile } from '@rodnapamet/contracts';
import { Dialog, Lead, Notice, TextButton } from '@rodnapamet/ui';
import { useLayoutEffect, useRef, useState, type ComponentProps } from 'react';
import { flushSync } from 'react-dom';
import { AboutForm } from './AboutForm.tsx';

export type GreetingText =
  /** With {name} in the place of the name. */
  | 'hello'
  | 'changeName'
  | 'close'
  | 'nameChanged'
  /** With {day} in the place of the day on which they turn 18. */
  | 'young';

/** Greets members by their name, which they can change here. */
export function Greeting({
  profile: { name, grownUpOn },
  isNew,
  form,
  texts,
  onChange,
}: {
  readonly profile: NonNullable<OwnProfile['profile']>;
  /** Takes the place of the form that asked for the name, and with it the focus. */
  readonly isNew: boolean;
  readonly form: Omit<ComponentProps<typeof AboutForm>, 'name' | 'birthday' | 'onDone'>;
  readonly texts: Readonly<Record<GreetingText, string>>;
  readonly onChange: (name: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [news, setNews] = useState<string>();
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (isNew) place.current?.focus();
  }, [isNew]);

  const day = new Intl.DateTimeFormat(form.language, { dateStyle: 'long', timeZone: 'UTC' });
  const close = () => {
    setIsOpen(false);
  };
  return (
    <div tabIndex={-1} ref={place}>
      <Lead strong>{texts.hello.replace('{name}', () => name)}</Lead>
      {grownUpOn && <p>{texts.young.replace('{day}', day.format(new Date(grownUpOn)))}</p>}
      <TextButton
        onClick={() => {
          setNews(undefined);
          setIsOpen(true);
        }}
      >
        {texts.changeName}
      </TextButton>
      <Notice>{news}</Notice>
      <Dialog title={texts.changeName} closeLabel={texts.close} open={isOpen} onClose={close}>
        {isOpen && (
          <AboutForm
            {...form}
            name={name}
            onDone={(newName) => {
              flushSync(close);
              onChange(newName);
              setNews(texts.nameChanged);
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
