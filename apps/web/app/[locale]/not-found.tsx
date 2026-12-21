import { Lead, Parchment, Stripe } from '@rodnapamet/ui';
import { useLocale, useTranslations } from 'next-intl';
import { addressOf } from '../../src/shell/places.ts';
import { Shell } from '../../src/shell/Shell.tsx';

export default function NotFound() {
  const t = useTranslations('notFound');
  const locale = useLocale();
  return (
    <Shell here="/">
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment tall>
        <Lead>{t('text')}</Lead>
        <Lead>
          <a href={addressOf('/', locale)}>{t('back')}</a>
        </Lead>
      </Parchment>
    </Shell>
  );
}
