import { copiesOf, type Extent, type PictureCopy } from './copies.ts';
import { RIGHTS_FOR_MACHINES } from './dublin-core.ts';
import type { ItemKind, Rights } from './item.ts';

/** In each language in which it is said. "none" is for what a person wrote, in whatever language that was. */
export interface Words {
  bg?: string[];
  en?: string[];
  none?: string[];
}

export interface Labelled {
  readonly label: Words;
  readonly value: Words;
}

/** What the programs of libraries learn of an item. All of it stands on its page too. */
export interface Lent {
  /** Where the site answers questions about the item. */
  readonly address: string;
  readonly kind: ItemKind;
  readonly title: string;
  readonly description: string | null;
  readonly rights: Rights;
  /** What is known about it, as people read it. */
  readonly facts: readonly Labelled[];
  /** What one may do with it, as people read it. */
  readonly terms: Labelled;
  /** Its page in each language. */
  readonly homes: readonly { readonly address: string; readonly language: string }[];
  readonly site: { readonly address: string; readonly name: Words };
  /** Each page and how large it is as it was sent. */
  readonly pages: readonly (Extent & { readonly number: number })[];
  readonly nameOfPage: (number: number) => Words;
}

const CONTEXT = 'http://iiif.io/api/presentation/3/context.json';

/** How a manifest is sent, so that a program knows what it has got. */
export const TYPE_OF_MANIFEST = `application/ld+json;profile="${CONTEXT}"` as const;

/** A longer work has none. Nobody has sent one yet, and its pages can still be read on the site. */
export const MOST_IN_MANIFEST = 10_000;

/**
 * An item as the programs of libraries and archives all over the world read it, so that somebody can lay a page of
 * ours beside one of theirs: a manifest of IIIF, https://iiif.io/api/presentation/3.0/. The pictures stay with us.
 */
export function manifestOf(item: Lent) {
  const { address, kind, title, description, rights, pages } = item;
  const own = `${address}/manifest`;
  return {
    '@context': CONTEXT as typeof CONTEXT,
    ...{ id: own, type: 'Manifest' as const, label: { none: [title] } },
    ...(description !== null && { summary: asTexts({ none: [description] }) }),
    metadata: item.facts.map(labelled),
    requiredStatement: labelled(item.terms),
    rights: RIGHTS_FOR_MACHINES[rights],
    provider: [
      {
        ...{ id: item.site.address, type: 'Agent' as const, label: item.site.name },
        homepage: [pageOnTheWeb(item.site.address, item.site.name)],
      },
    ],
    homepage: item.homes.map((home) => ({
      ...pageOnTheWeb(home.address, { none: [title] }),
      language: [home.language],
    })),
    thumbnail: pages.slice(0, 1).flatMap((page) => smallest(viewsOf(address, page))),
    // Two pages beside each other, as in the book, with the cover alone.
    behavior: [kind === 'book' && pages.length > 1 ? ('paged' as const) : ('individuals' as const)],
    items: pages.map((page) => {
      const { number, width, height } = page;
      const views = viewsOf(address, page);
      const canvas = `${own}/pages/${number}`;
      return {
        ...{ id: canvas, type: 'Canvas' as const, label: item.nameOfPage(number) },
        ...{ width, height, thumbnail: smallest(views) },
        items: [
          {
            ...{ id: `${canvas}/pictures`, type: 'AnnotationPage' as const },
            items: views.slice(-1).map((body) => ({
              ...{ id: `${canvas}/picture`, type: 'Annotation' as const },
              ...{ motivation: 'painting' as const, body, target: canvas },
            })),
          },
        ],
      };
    }),
  };
}

/** The copies of a page that the site has, from the smallest to the largest. */
const viewsOf = (address: string, page: Lent['pages'][number]) =>
  copiesOf(page).map(({ name, width, height }: PictureCopy) => ({
    ...{ id: `${address}/pages/${page.number}/views/${name}`, type: 'Image' as const },
    ...{ format: 'image/webp' as const, width, height },
  }));

const smallest = (views: ReturnType<typeof viewsOf>) => views.slice(0, 1);

const pageOnTheWeb = (address: string, label: Words) => ({
  ...{ id: address, type: 'Text' as const, label, format: 'text/html' as const },
});

const labelled = ({ label, value }: Labelled) => ({ label, value: asTexts(value) });

/** Programs take a text between "<" and ">" for HTML. What people wrote to us never is, and the space says so. */
const asTexts = (words: Words): Words =>
  Object.fromEntries(
    Object.entries(words).map(([language, texts]: [string, string[]]) => [
      language,
      texts.map((text) => (/^<[^]*>$/u.test(text) ? `${text} ` : text)),
    ]),
  );
