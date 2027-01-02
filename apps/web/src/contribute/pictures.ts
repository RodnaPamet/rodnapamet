import type { OwnItemPage } from '@rodnapamet/contracts';
import type { Seen } from './Questions.tsx';

/** Our copies of the files of an item that are checked: one of each photograph, and one of each page. */
export function picturesOf(
  { files }: Pick<OwnItemPage, 'files'>,
  /** From the contract, with "{id}" and "{name}" in it. */
  path: string,
  alt: string,
): Seen[] {
  return files.flatMap(({ id, views, pages = 0, hidden }) => {
    const view = (name: string) => path.replace('{id}', id).replace('{name}', name);
    if (pages > 0) {
      return Array.from({ length: pages }, (_, before) => {
        const page = `?page=${String(before + 1)}`;
        return { id: `${id}${page}`, src: `${view('medium')}${page}`, alt, hidden };
      });
    }
    const name = (['medium', 'small'] as const).find((one) => views.includes(one));
    return name ? [{ id, src: view(name), alt, hidden }] : [];
  });
}

/** The files of an item once those that are checked are in the order that is named here. */
export function inOrder(files: OwnItemPage['files'], ids: readonly string[]): OwnItemPage['files'] {
  const checked = ids.values();
  return files.map((file) => {
    if (file.state !== 'ready') return file;
    const next = checked.next().value;
    return files.find((one) => one.id === next) ?? file;
  });
}
