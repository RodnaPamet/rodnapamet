import { askPasskey, signInWithPasskey } from '@rodnapamet/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { OUR_EMAIL } from '../contact/our-email.ts';
import { addressOf } from '../shell/places.ts';
import { PasskeyButton } from './PasskeyButton.tsx';

/** The way in with a passkey, with its words. It stands below the other ways. */
export function ByPasskey() {
  const t = useTranslations('account');
  return (
    <PasskeyButton
      paths={{ ask: askPasskey.path, enter: signInWithPasskey.path }}
      next={addressOf('/moyat-profil', useLocale())}
      texts={{
        enter: t('passkey.enter'),
        sending: t('sending'),
        stopped: t('passkey.stopped'),
        gone: t('passkey.gone'),
        tooMany: t('tooMany'),
        failed: t('failed', { email: OUR_EMAIL }),
      }}
    />
  );
}
