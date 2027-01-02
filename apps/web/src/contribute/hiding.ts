import type { DraftWish } from '@rodnapamet/contracts';
import { HIDDEN_RADIUS, MOST_HIDDEN, type HiddenPlace } from '@rodnapamet/domain';
import { useRef, useState } from 'react';
import { filled } from '../forms/filled.ts';
import type { Placed } from './questions/Placing.tsx';
import { middle, waysOf, type PlacingTexts } from './placed.ts';
import type { Spot } from './spot.ts';

export type HidingTexts = PlacingTexts &
  Readonly<Record<'touch' | 'move' | 'one' | 'size' | 'remove', string>>;

/** A face in the last row of a school photograph, as a slider can choose it. */
const SMALLEST = 10;

/** A face among some others, until somebody has shown how large the faces of this picture are. */
const FIRST_RADIUS = 40;

/** What of a draft matters here. */
export type Hiding = Pick<DraftWish, 'hidden' | 'showsLiving'>;

/** What nobody else shall see in one of the pictures of a draft. */
const hiddenIn = ({ hidden = [] }: Hiding, file: string | undefined): readonly HiddenPlace[] =>
  hidden.find((one) => one.file === file)?.places ?? [];

/** Hides faces in the picture that somebody sees: with a touch, or with a button and the arrow keys. */
export function useHiding<Draft extends Hiding>(
  file: string | undefined,
  draft: Draft,
  onDraft: (draft: Draft) => void,
  texts: HidingTexts,
) {
  const [chosen, setChosen] = useState<{ readonly place: number; readonly isCalled: boolean }>();
  const radius = useRef(FIRST_RADIUS);
  /** Where the focus goes back to. */
  const opener = useRef<HTMLElement>(null);
  const adder = useRef<HTMLButtonElement>(null);

  const veils = hiddenIn(draft, file);
  const change = (places: readonly HiddenPlace[]) => {
    if (file === undefined) return;
    const others = (draft.hidden ?? []).filter((one) => one.file !== file);
    onDraft({ ...draft, hidden: places.length > 0 ? [...others, { file, places }] : others });
  };
  const choose = (place: number, button: HTMLElement | null) => {
    opener.current = button;
    setChosen({ place, isCalled: button !== null });
  };
  const add = (spot: Spot, button: HTMLElement | null) => {
    if (veils.length >= MOST_HIDDEN) return;
    change([...veils, { ...spot, radius: radius.current }]);
    choose(veils.length, button);
  };

  const place = chosen?.place ?? -1;
  const veil = veils[place];
  const move = (moved: HiddenPlace) => {
    radius.current = moved.radius;
    change(veils.map((one, at) => (at === place ? moved : one)));
  };
  const placed: Placed | undefined = veil && {
    name: filled(texts.one, { number: place + 1 }),
    sliders: [
      {
        ...{ label: texts.size, value: veil.radius, min: SMALLEST, max: HIDDEN_RADIUS.max },
        onMove: (to) => {
          move({ ...veil, radius: to });
        },
      },
      ...waysOf(veil, texts, (spot) => {
        move({ ...veil, ...spot });
      }),
    ],
    ready: texts.ready,
    onReady: () => {
      setChosen(undefined);
      opener.current?.focus();
    },
    remove: texts.remove,
    onRemove: () => {
      change(veils.filter((_, at) => at !== place));
      setChosen(undefined);
      adder.current?.focus();
    },
  };

  return {
    /** While nobody changes anything. */
    shown: draft.showsLiving === true ? veils : [],
    /** For the picture and what stands around it. */
    around: {
      sentence: veil ? filled(texts.move, { number: place + 1 }) : texts.touch,
      isCalled: chosen?.isCalled === true,
      placed,
    },
    onPicture: {
      ...{ veils, chosen: chosen?.place },
      onPoint: (spot: Spot) => {
        add(spot, null);
      },
      onVeil: (at: number) => {
        choose(at, null);
      },
    },
    /** For the question beneath it. */
    asked: {
      ...{ veils: file === undefined ? undefined : veils, adder, onMove: choose },
      onAdd: (button: HTMLElement) => {
        add(middle, button);
      },
    },
    onLeave: () => {
      setChosen(undefined);
    },
  };
}
