'use client';

import type { OwnAccount } from '@rodnapamet/contracts';
import { RibbonButton } from '@rodnapamet/ui';
import { signOutHere } from './sign-out.ts';

/** Takes the place of what can be changed only soon after a sign-in. */
export function SignInAgain({
  own,
  session,
  doors,
  texts,
  onFailed,
}: {
  readonly own: OwnAccount;
  readonly session: string;
  readonly doors: Readonly<Record<'email' | 'phone', string>>;
  readonly texts: Readonly<Record<'signInAgain' | 'signInAgainHow', string>>;
  readonly onFailed: () => void;
}) {
  const go = async () => {
    const door = own.email === null ? doors.phone : doors.email;
    if (!(await signOutHere(session, door))) onFailed();
  };
  return (
    <>
      <p>{texts.signInAgainHow}</p>
      <RibbonButton onClick={() => void go()}>{texts.signInAgain}</RibbonButton>
    </>
  );
}
