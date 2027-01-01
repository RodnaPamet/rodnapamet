/**
 * What becomes of an item, in this order when all goes well: somebody describes it ("draft"), sends it with
 * its files ("uploaded"), the server checks and prepares them ("processing"), one of us looks at it
 * ("in_review"), and everybody can see it ("published"). "hidden" is what we have taken away until
 * somebody has decided about it. "removed" is the end: of such an item only the number stays.
 */
export const ITEM_STATES = [
  'draft',
  'uploaded',
  'processing',
  'in_review',
  'published',
  'hidden',
  'removed',
] as const;

export type ItemState = (typeof ITEM_STATES)[number];

/** "server": a program of ours, which acts without anybody asking. */
export const MOVERS = ['contributor', 'server', 'team'] as const;

export type Mover = (typeof MOVERS)[number];

/** Whatever is not here is forbidden. */
const MOVES: Readonly<Record<ItemState, Partial<Record<ItemState, readonly Mover[]>>>> = {
  draft: {
    uploaded: ['contributor'],
    removed: ['contributor', 'server'],
  },
  uploaded: {
    // They have forgotten something, and nobody has begun with it. Or somebody on it has changed their mind.
    draft: ['contributor', 'server'],
    processing: ['server'],
    removed: ['contributor', 'server'],
  },
  processing: {
    // A file is broken or is not what it says, and the contributor can send another one. Or a mind has changed.
    draft: ['server'],
    in_review: ['server'],
    // Only what needs no review: see review.ts.
    published: ['server'],
    removed: ['contributor', 'server'],
  },
  in_review: {
    draft: ['contributor', 'server', 'team'],
    published: ['team'],
    // So that nobody sends it again before a second one of us has decided about it.
    hidden: ['team'],
    removed: ['contributor', 'server', 'team'],
  },
  published: {
    // Whoever wants to change something takes it back first, and it is looked at like a new one.
    draft: ['contributor'],
    hidden: ['server', 'team'],
    removed: ['contributor', 'server', 'team'],
  },
  hidden: {
    // Only we send it back, and then somebody looks at it again. Otherwise a trusted member could publish what we have
    // just hidden.
    draft: ['team'],
    published: ['team'],
    removed: ['contributor', 'server', 'team'],
  },
  removed: {},
};

/** Whether this mover can bring an item from one state into the other. */
export const canMove = (mover: Mover, from: ItemState, to: ItemState): boolean =>
  MOVES[from][to]?.includes(mover) ?? false;

/** Whether anybody can. The database refuses everything else, whoever asks. */
export const isMove = (from: ItemState, to: ItemState): boolean => MOVES[from][to] !== undefined;

/** While it is a draft the contributor can change what stands there, and nobody can ever change it for them. */
export const isOpen = (state: ItemState): boolean => state === 'draft';
