/** Who is looking. Every question about what may be seen starts from this. */
export type Viewer = Visitor | Member;

/** Someone who has not signed in. */
export interface Visitor {
  readonly kind: 'visitor';
}

export interface Member {
  readonly kind: 'member';
  readonly id: string;
}

export const VISITOR: Visitor = { kind: 'visitor' };
