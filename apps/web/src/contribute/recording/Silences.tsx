'use client';

import { clockOf } from '@rodnapamet/domain';
import { TextButton } from '@rodnapamet/ui';
import css from '../../accounts/Devices.module.css';
import { filled } from '../../forms/filled.ts';
import { type Heard, type Muted, type Part, placeIn, withoutMoment } from './interview.ts';
import type { Silence, SilenceTexts } from './silence.ts';

/** Where the silence begins, and what to do next. */
export function Begins({
  silence: { from, next, isFull, onBegin },
  now,
  parts,
  texts,
}: {
  readonly silence: Silence;
  readonly now: Heard | undefined;
  readonly parts: readonly Part[];
  readonly texts: SilenceTexts;
}) {
  return (
    <>
      {isFull && <p>{texts.full}</p>}
      {now && !isFull && (
        <TextButton name="muted" onClick={onBegin}>
          {filled(texts.begins, { place: placeIn(parts, now) })}
        </TextButton>
      )}
      {from && (
        <p>
          {filled(texts.from, { place: placeIn(parts, from) })}
          {!next && ` ${texts.goOn}`}
        </p>
      )}
    </>
  );
}

/** Every moment that is silent, to be heard once more or not to be silent after all. */
export function Silences({
  muted,
  parts,
  texts,
  onListen,
  onMuted,
}: {
  readonly muted: readonly Muted[];
  readonly parts: readonly Part[];
  readonly texts: SilenceTexts;
  readonly onListen: (place: Heard) => void;
  readonly onMuted: (muted: readonly Muted[]) => void;
}) {
  const all = parts.flatMap(({ file }) =>
    (muted.find((one) => one.file === file)?.moments ?? []).map((moment) => ({ file, moment })),
  );
  if (all.length === 0) return <p>{texts.none}</p>;
  return (
    <ol className={css['devices']} aria-label={texts.list}>
      {all.map(({ file, moment }) => {
        const place = { file, second: moment.from };
        const begins = placeIn(parts, place);
        return (
          <li key={begins}>
            <b>{`${begins} – ${clockOf(moment.to)}`}</b>
            <TextButton
              onClick={() => {
                onListen(place);
              }}
            >
              {filled(texts.listen, { from: begins })}
            </TextButton>
            <TextButton
              onClick={() => {
                onMuted(withoutMoment(muted, { file, moment }));
              }}
            >
              {filled(texts.remove, { from: begins })}
            </TextButton>
          </li>
        );
      })}
    </ol>
  );
}
