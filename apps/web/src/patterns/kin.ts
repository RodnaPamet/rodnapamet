import type { TreeFamily } from '@rodnapamet/ui';

/** The nearest relatives of one person, as the side of the tree names them. */
export function kinOf(id: string, families: readonly TreeFamily[]) {
  const own = families.filter(({ parents }) => parents.includes(id));
  const born = families.filter(({ children }) => children.includes(id));
  const others = (ids: readonly string[]) => ids.filter((other) => other !== id);
  return {
    parents: born.flatMap(({ parents }) => parents),
    partners: own.flatMap(({ parents }) => others(parents)),
    siblings: born.flatMap(({ children }) => others(children)),
    children: own.flatMap(({ children }) => children),
  };
}
