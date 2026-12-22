/** Places on the sheet are counted in pixels from its upper left corner. */
export interface TreePerson {
  readonly id: string;
  readonly name: string;
  /** Years, or that somebody is alive. */
  readonly about: string;
  /** Whose side of the family. It decides the colour of the embroidery. */
  readonly branch: 'father' | 'mother';
  readonly at: { readonly x: number; readonly y: number };
}

export interface TreeFamily {
  /** One or two. */
  readonly parents: readonly string[];
  readonly children: readonly string[];
}

export const CARD = { width: 190, height: 76, gap: 26, row: 150, margin: 44 } as const;

/** Where the card in this column and row lies. Half columns are allowed. */
export const placeAt = (column: number, row: number) => ({
  x: CARD.margin + column * (CARD.width + CARD.gap),
  y: CARD.margin + row * CARD.row,
});

/** How large the sheet must be for all cards. */
export const sizeOf = (people: readonly TreePerson[]) => ({
  width: Math.max(0, ...people.map(({ at }) => at.x + CARD.width)) + CARD.margin,
  height: Math.max(0, ...people.map(({ at }) => at.y + CARD.height)) + CARD.margin,
});

/** One line for each family: between the parents, down, and to each child. */
export function linesOf(
  people: readonly TreePerson[],
  families: readonly TreeFamily[],
): readonly string[] {
  const placeOf = new Map(people.map(({ id, at }) => [id, at]));
  const places = (ids: readonly string[]) => ids.flatMap((id) => placeOf.get(id) ?? []);
  const middle = ({ x }: { readonly x: number }) => x + CARD.width / 2;

  return families.flatMap((family) => {
    const parents = places(family.parents).toSorted((a, b) => a.x - b.x);
    const [left, right = left] = parents;
    if (!left || !right) return [];
    const y = left.y + CARD.height / 2;
    const from = (middle(left) + middle(right)) / 2;
    const couple = left === right ? '' : `M${left.x + CARD.width} ${y}H${right.x}`;
    // A single parent stands above the line, a couple has it between them.
    const start = left === right ? left.y + CARD.height : y;
    const turn = left.y + CARD.height + (CARD.row - CARD.height) / 2;
    const down = places(family.children).map(
      (child) => `M${from} ${start}V${turn}H${middle(child)}V${child.y}`,
    );
    return [couple + down.join('')].filter(Boolean);
  });
}

/**
 * How far to move one way so that a card can be seen: not at all when it is in the window already,
 * otherwise until it stands in the middle.
 */
export function intoView(card: Span, window: Span): number {
  const seen = card.from >= window.from && card.from + card.size <= window.from + window.size;
  return seen ? window.from : card.from + (card.size - window.size) / 2;
}

interface Span {
  readonly from: number;
  readonly size: number;
}
