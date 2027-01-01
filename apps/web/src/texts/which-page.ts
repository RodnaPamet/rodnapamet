/** "12" behind the number of an item and a stroke is its twelfth page. */
const PAGE = /^([\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})\/([1-9]\d{0,6})$/u;

/** A page of something in the archive, as the addresses of the API name it. */
export interface WhichPage {
  readonly id: string;
  readonly number: number;
}

/** Which page the address means behind its "#". */
export function pageIn(behind: string): WhichPage | undefined {
  const [, id, number] = PAGE.exec(behind) ?? [];
  return id === undefined ? undefined : { id, number: Number(number) };
}

/** What stands behind the "#" for a page. */
export const behindFor = ({ id, number }: WhichPage): string => `#${id}/${String(number)}`;
