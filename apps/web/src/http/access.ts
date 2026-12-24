import {
  may,
  type Action,
  type LocalAction,
  type Member,
  type Standing,
  type Viewer,
} from '@rodnapamet/domain';

/** Who may use an address at all. What they then see is decided row by row in the database. */
export interface Access<V extends Viewer = Viewer> {
  /** For people who read the code or the documentation. */
  readonly who: string;
  /** Answers also without the password of a site that is not for everyone. */
  readonly isOutsideTheWall?: true;
  /** Whoever has not signed in has no standing. */
  readonly admits: (viewer: Viewer, standing: Standing | undefined) => viewer is V;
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

/**
 * For what only some members may do: docs/access.md. If it also matters which settlement something is
 * about, the use case has to ask, because only it knows. Such an address is for all members.
 */
export const whoMay = (action: Exclude<Action, LocalAction>): Access<Member> => ({
  who: `Whoever may "${action}", see docs/access.md`,
  admits: (viewer, standing): viewer is Member => viewer.kind === 'member' && may(standing, action),
});
