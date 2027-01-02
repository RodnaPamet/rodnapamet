interface Somebody {
  /** Where they are in the photograph: at a point with an "x", or at the edge of it. */
  readonly position?: object | undefined;
}

/** Nothing if it is not known of everybody where they are, or if there is only one. */
export function fromLeftToRight<Person extends Somebody>(
  people: readonly Person[],
): readonly Person[] | false {
  const known = people.flatMap((person) => {
    const { position } = person;
    return position && 'x' in position ? [{ person, x: Number(position.x) }] : [];
  });
  if (known.length < 2 || known.length < people.length) return false;
  return known.toSorted((one, other) => one.x - other.x).map(({ person }) => person);
}
