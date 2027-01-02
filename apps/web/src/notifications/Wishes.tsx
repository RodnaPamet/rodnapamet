'use client';

import type { NotificationWishes } from '@rodnapamet/contracts';
import { CHANNELS, NOTIFICATION_TOPICS, PACES } from '@rodnapamet/domain';
import { Alert, FormColumn, RibbonButton, SelectField } from '@rodnapamet/ui';
import { useState, type ReactNode, type SyntheticEvent } from 'react';
import { ask } from '../forms/ask.ts';
import { Done } from '../forms/Done.tsx';
import type { Locale } from '../i18n/routing.ts';
import { clocksFor, nameOfClock, SOFIA } from './clocks.ts';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

type Topic = (typeof NOTIFICATION_TOPICS)[number];
type Channel = (typeof CHANNELS)[number];

export interface WishesTexts extends Readonly<
  Record<
    | 'title'
    | 'submit'
    | 'sending'
    | 'done'
    | 'tooMany'
    | 'failed'
    | 'from'
    | 'until'
    | 'hours'
    | 'clock'
    | 'bulgaria',
    string
  >
> {
  readonly about: ReactNode;
  /** For whoever has no address to which we could write. */
  readonly noEmail: ReactNode;
  /** The name of each choice, by the way in which we tell and by what it is about. */
  readonly wishes: Readonly<Record<Channel, Readonly<Record<Topic, string>>>>;
  readonly paces: Readonly<Record<(typeof PACES)[number], string>>;
}

const fieldOf = (channel: Channel, topic: Topic) => `${channel} ${topic}`;

/** What the member wants to hear of outside the site, how often, and when not. */
export function Wishes({
  path,
  own,
  texts,
  language,
  onStale,
}: {
  readonly path: string;
  readonly own: NotificationWishes;
  readonly texts: WishesTexts;
  readonly language: Locale;
  readonly onStale: () => void;
}) {
  const [state, setState] = useState<'ready' | 'sending' | 'tooMany' | 'failed'>('ready');
  /** Counts how often something was kept on this visit. */
  const [kept, setKept] = useState(0);
  // Nobody has to choose about messages on a telephone that we do not know.
  const channels = CHANNELS.filter((channel) => channel === 'email' || own.phones > 0);
  const choices = channels.flatMap((channel) =>
    NOTIFICATION_TOPICS.map((topic) => ({ channel, topic })),
  );
  const clocks = clocksFor(own.quietHours.timeZone);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === 'sending') return;
    const entries = new FormData(event.currentTarget);
    setState('sending');
    const { outcome } = await ask('PUT', path, {
      wishes: choices.map((one) => ({
        ...one,
        pace: entries.get(fieldOf(one.channel, one.topic)),
      })),
      quietHours: {
        timeZone: entries.get('clock') ?? own.quietHours.timeZone,
        from: Number(entries.get('from')),
        until: Number(entries.get('until')),
      },
    });
    if (outcome === 'done') {
      setState('ready');
      setKept(kept + 1);
    } else if (outcome === 'notYou') {
      onStale();
    } else {
      setState(outcome === 'tooMany' ? 'tooMany' : 'failed');
    }
  };

  return (
    <>
      <h2>{texts.title}</h2>
      {texts.about}
      {!own.hasEmail && <Alert>{texts.noEmail}</Alert>}
      {kept > 0 && state === 'ready' && <Done key={kept}>{texts.done}</Done>}
      <FormColumn aria-label={texts.title} onSubmit={(event) => void submit(event)}>
        {choices.map(({ channel, topic }) => (
          <SelectField
            key={fieldOf(channel, topic)}
            label={texts.wishes[channel][topic]}
            name={fieldOf(channel, topic)}
            autoComplete="off"
            defaultValue={
              own.wishes.find((wish) => wish.channel === channel && wish.topic === topic)?.pace
            }
          >
            {PACES.map((pace) => (
              <option key={pace} value={pace}>
                {texts.paces[pace]}
              </option>
            ))}
          </SelectField>
        ))}
        <Hour name="from" label={texts.from} chosen={own.quietHours.from} />
        <Hour name="until" label={texts.until} chosen={own.quietHours.until} hint={texts.hours} />
        {clocks.length > 1 && (
          <SelectField
            label={texts.clock}
            name="clock"
            autoComplete="off"
            defaultValue={own.quietHours.timeZone}
          >
            {clocks.map((clock) => (
              <option key={clock} value={clock}>
                {clock === SOFIA ? texts.bulgaria : nameOfClock(clock, language)}
              </option>
            ))}
          </SelectField>
        )}
        {(state === 'tooMany' || state === 'failed') && <Alert tone="error">{texts[state]}</Alert>}
        <RibbonButton type="submit">
          {state === 'sending' ? texts.sending : texts.submit}
        </RibbonButton>
      </FormColumn>
    </>
  );
}

function Hour({
  name,
  label,
  chosen,
  hint,
}: {
  readonly name: string;
  readonly label: string;
  readonly chosen: number;
  readonly hint?: string;
}) {
  return (
    <SelectField label={label} name={name} autoComplete="off" defaultValue={chosen} hint={hint}>
      {HOURS.map((hour) => (
        <option key={hour} value={hour}>
          {`${String(hour)}:00`}
        </option>
      ))}
    </SelectField>
  );
}
