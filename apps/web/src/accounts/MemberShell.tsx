import { signOut } from '@rodnapamet/contracts';
import { useLocale, useTranslations } from 'next-intl';
import type { ComponentProps } from 'react';
import { addressOf } from '../shell/places.ts';
import { Shell } from '../shell/Shell.tsx';
import { SignOut } from './SignOut.tsx';

/** The frame of a page in the part for members. Its menu ends with the way out. */
export function MemberShell(props: Omit<ComponentProps<typeof Shell>, 'wayOut'>) {
  const t = useTranslations();
  const home = addressOf('/', useLocale());
  const wayOut = (
    <SignOut to={signOut.path} home={home} failed={t('account.notSignedOut')}>
      {t('menu.signOut')}
    </SignOut>
  );
  return <Shell {...props} wayOut={wayOut} />;
}
