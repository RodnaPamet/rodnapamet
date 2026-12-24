'use client';

import type { OwnProfile } from '@rodnapamet/contracts';
import { STAFF } from '@rodnapamet/domain';
import { Alert } from '@rodnapamet/ui';
import type { ReactNode } from 'react';
import { NotThere, useOwn, type MissingText } from '../accounts/own.tsx';

export function isOfTeam({ roles }: { readonly roles: OwnProfile['roles'] }): boolean {
  return roles.some((role) => STAFF.includes(role));
}

/**
 * Shows its part only to our team. The server asks for the right again with every request: this only
 * spares everybody else a page with which they can do nothing.
 */
export function OnlyTeam({
  profile,
  home,
  texts,
  children,
}: {
  /** Where one asks who is signed in. */
  readonly profile: string;
  readonly home: string;
  readonly texts: Readonly<Record<MissingText | 'notTeam', string>>;
  readonly children: (viewer: { readonly isAdmin: boolean }, onStale: () => void) => ReactNode;
}) {
  const { own, setOwn, refresh } = useOwn<OwnProfile>(profile);
  if (typeof own === 'string') {
    const again = () => {
      setOwn('loading');
      refresh();
    };
    return (
      <NotThere reason={own} home={home} onAgain={again} texts={texts}>
        {null}
      </NotThere>
    );
  }
  if (!isOfTeam(own)) return <Alert>{texts.notTeam}</Alert>;
  return children({ isAdmin: own.roles.includes('admin') }, refresh);
}
