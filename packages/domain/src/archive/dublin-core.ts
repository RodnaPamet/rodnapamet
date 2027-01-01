import type { ShownMention } from '../visibility/redact.ts';
import type { ItemFacts, ItemKind, Rights } from './item.ts';
import type { MentionRole } from './mention.ts';

/**
 * How libraries and archives all over the world describe what they have: the fifteen fields of Dublin Core.
 * Each of them can stand more than once or not at all. "publisher", "relation" and "format" are left to
 * whoever writes the description out: the first is always us, the others are about the files.
 */
export type DublinCore = Readonly<Partial<Record<DublinCoreField, readonly string[]>>>;

export type DublinCoreField =
  | 'contributor'
  | 'coverage'
  | 'creator'
  | 'date'
  | 'description'
  | 'identifier'
  | 'language'
  | 'rights'
  | 'source'
  | 'subject'
  | 'title'
  | 'type';

/** The words for "type" are a list of their own: the DCMI Type Vocabulary. */
const TYPES: Readonly<Record<ItemKind, string>> = {
  photo: 'StillImage',
  album: 'Collection',
  document: 'Text',
  book: 'Text',
  audio: 'Sound',
  map: 'StillImage',
};

/** "In copyright", "public domain" and "no known copyright", as machines read them. They want "http" and not "https". */
export const RIGHTS_FOR_MACHINES: Readonly<Record<Rights, string>> = {
  own_work: 'http://rightsstatements.org/vocab/InC/1.0/',
  permission: 'http://rightsstatements.org/vocab/InC/1.0/',
  expired: 'http://creativecommons.org/publicdomain/mark/1.0/',
  author_unknown: 'http://rightsstatements.org/vocab/NKC/1.0/',
};

/** What everybody can see of an item. */
export interface Described extends Pick<
  ItemFacts,
  | 'date'
  | 'dated'
  | 'description'
  | 'institution'
  | 'kind'
  | 'language'
  | 'rights'
  | 'source'
  | 'title'
> {
  /** The address of its page. */
  readonly address: string;
  /** The names of its towns and villages. */
  readonly places: readonly string[];
  readonly mentions: readonly ShownMention[];
}

export function dublinCoreOf(item: Described): DublinCore {
  const named = (...roles: readonly MentionRole[]) =>
    item.mentions.filter(({ role }) => roles.includes(role)).map(({ name }) => name);
  const fields: Readonly<Record<DublinCoreField, readonly (string | null | undefined)[]>> = {
    title: [item.title],
    creator: named('made'),
    contributor: named('speaks'),
    subject: named('shown', 'named'),
    description: [item.description],
    // The notation is the one that Dublin Core recommends. The words say what a machine cannot read.
    date: [item.date?.edtf, item.dated],
    type: [TYPES[item.kind]],
    identifier: [item.address],
    source: [item.source, item.institution],
    language: [item.language],
    coverage: item.places,
    rights: [item.rights && RIGHTS_FOR_MACHINES[item.rights]],
  };
  const known = Object.entries(fields).flatMap(([field, values]) => {
    const texts = values.filter((value) => typeof value === 'string');
    return texts.length > 0 ? [[field, texts] as const] : [];
  });
  return Object.fromEntries(known);
}
