import { Lead, Parchment, RibbonButton, Stripe } from '@rodnapamet/ui';
import type { Locale } from '../i18n/routing.ts';
import bg from './messages/bg.json' with { type: 'json' };
import en from './messages/en.json' with { type: 'json' };

/** Every page carries these texts, in case it fails. So they are not among the others. */
export const TEXTS = { bg, en } satisfies Record<Locale, unknown>;

/** What a visitor reads when a page failed. It must not need anything that may have failed itself. */
export function Broken({
  locale,
  error,
}: {
  readonly locale: Locale;
  readonly error: { readonly digest?: string };
}) {
  const t = TEXTS[locale];
  return (
    <main lang={locale}>
      <Stripe tone="red" level={1}>
        {t.title}
      </Stripe>
      <Parchment>
        <Lead>{t.text}</Lead>
        <p>
          <RibbonButton
            onClick={() => {
              window.location.reload();
            }}
          >
            {t.again}
          </RibbonButton>
        </p>
        <Lead>
          {/* A new start instead of a quick change of page: what broke may still be in memory. */}
          <a href={locale === 'bg' ? '/' : `/${locale}`}>{t.back}</a>
        </Lead>
        {/* Our records of what went wrong carry the same number. */}
        {error.digest !== undefined && (
          <p>
            {t.number} {error.digest}
          </p>
        )}
      </Parchment>
    </main>
  );
}
