import type { Member, Viewer } from '@rodnapamet/domain';

/** Who may use an address at all. What they then see is decided row by row in the database. */
export interface Access<V extends Viewer = Viewer> {
  /** For people who read the code or the documentation. */
  readonly who: string;
  /** Answers also without the password of a site that is not for everyone. */
  readonly isOutsideTheWall?: true;
  readonly admits: (viewer: Viewer) => viewer is V;
}

export const EVERYONE: Access = {
  who: 'Everyone',
  admits: (viewer): viewer is Viewer => Boolean(viewer),
};

/** For the machines that watch over a server. They learn nothing that has to stay inside. */
export const WATCHERS: Access = {
  ...EVERYONE,
  who: 'Everyone, also without the password of a test site',
  isOutsideTheWall: true,
};

export const MEMBERS: Access<Member> = {
  who: 'Everyone who has signed in',
  admits: (viewer) => viewer.kind === 'member',
};
