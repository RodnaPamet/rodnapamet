import { describe, expect, it } from 'vitest';

import { canMove, isMove, isOpen, ITEM_STATES, MOVERS, type ItemState } from './state.ts';

const [C, S, T] = MOVERS;

/** Every change of state that there is, with everybody who can make it. All others are forbidden. */
const ALLOWED: readonly (readonly [ItemState, ItemState, readonly string[]])[] = [
  ['draft', 'uploaded', [C]],
  ['draft', 'removed', [C, S]],
  ['uploaded', 'draft', [C, S]],
  ['uploaded', 'processing', [S]],
  ['uploaded', 'removed', [C, S]],
  ['processing', 'draft', [S]],
  ['processing', 'in_review', [S]],
  ['processing', 'published', [S]],
  ['processing', 'removed', [C, S]],
  ['in_review', 'draft', [C, S, T]],
  ['in_review', 'published', [T]],
  ['in_review', 'hidden', [T]],
  ['in_review', 'removed', [C, S, T]],
  ['published', 'draft', [C]],
  ['published', 'hidden', [S, T]],
  ['published', 'removed', [C, S, T]],
  ['hidden', 'draft', [T]],
  ['hidden', 'published', [T]],
  ['hidden', 'removed', [C, S, T]],
];

const MATRIX = ITEM_STATES.flatMap((from) => ITEM_STATES.map((to) => [from, to] as const));

describe('every change of state', () => {
  it.each(MATRIX)('from %s to %s', (from, to) => {
    const movers = ALLOWED.find(([one, other]) => one === from && other === to)?.[2] ?? [];
    expect(MOVERS.filter((mover) => canMove(mover, from, to))).toEqual(movers);
    expect(isMove(from, to)).toBe(movers.length > 0);
  });
});

describe('what the states promise', () => {
  it('nothing comes back once it is removed', () => {
    expect(ITEM_STATES.filter((to) => isMove('removed', to))).toEqual([]);
  });

  it('everything can be removed by whoever has sent it', () => {
    const kept = ITEM_STATES.filter((from) => !canMove('contributor', from, 'removed'));
    expect(kept).toEqual(['removed']);
  });

  it('contributors publish nothing themselves', () => {
    expect(ITEM_STATES.filter((from) => canMove('contributor', from, 'published'))).toEqual([]);
  });

  it('what we have hidden is not sent again by whoever has sent it', () => {
    expect(ITEM_STATES.filter((to) => canMove('contributor', 'hidden', to))).toEqual(['removed']);
  });

  it('only a draft can be changed', () => {
    expect(ITEM_STATES.filter(isOpen)).toEqual(['draft']);
  });
});
