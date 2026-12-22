'use client';

import { useSyncExternalStore } from 'react';
import { VERSION_COOKIE } from '../version-cookie.ts';
import css from './Shell.module.css';

const never = () => () => undefined;
const version = () =>
  document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(`${VERSION_COOKIE}=`))
    ?.slice(VERSION_COOKIE.length + 1);

/** Tells whoever tries a change whether it has arrived. Nobody else ever sees it. */
export function StagingVersion({ label }: { readonly label: string }) {
  const shown = useSyncExternalStore(never, version, () => undefined);
  return (
    shown && (
      <span className={css['staging']}>
        {label} {shown}
      </span>
    )
  );
}
