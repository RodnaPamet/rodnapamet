import { getNotificationWishes, listNotifications, seeNotifications } from '@rodnapamet/contracts';
import { NOTIFICATION_KINDS } from '@rodnapamet/domain';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { OwnNotifications } from '../../../../src/notifications/OwnNotifications.tsx';
import { addressOf } from '../../../../src/shell/places.ts';
import { itemPage } from '../../../../src/shell/site-map.ts';
import { unlisted } from '../../../../src/shell/unlisted.ts';

const HERE = '/moyat-profil/izvestiya';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('notifications'))('title'));
}

/** The same page for everybody: what belongs to one person comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations('notifications');
  const news = useTranslations('notifications.news');
  const wishes = useTranslations('notifications.wishes');
  const profile = useTranslations('profile');
  const account = useTranslations('account');
  const language = useLocale();
  const ways = addressOf('/moyat-profil/vhod', language);
  const consents = addressOf('/moyat-profil/saglasiya', language);
  const kinds = NOTIFICATION_KINDS.map((kind) => [kind, news(`kinds.${kind}`)]);
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{profile('noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <OwnNotifications
          paths={{
            news: listNotifications.path,
            seen: seeNotifications.path,
            wishes: getNotificationWishes.path,
          }}
          pages={{
            home: addressOf('/', language),
            tell: addressOf('/prinos/zapis', language),
            interview: addressOf('/prinos/interviu', language),
            shown: addressOf(itemPage(''), language),
            items: addressOf('/moyat-profil/zapisi', language),
            correction: addressOf('/popravka', language),
            missing: addressOf('/lipsva-myasto', language),
            steward: addressOf('/pazitel', language),
          }}
          language={language}
          texts={{
            loading: t('loading'),
            notLoaded: t('notLoaded'),
            again: profile('again'),
            notYou: profile('notYou'),
            signIn: profile('signIn'),
            news: {
              title: news('title'),
              none: news('none'),
              untitled: news('untitled'),
              gone: news('gone'),
              near: news('near', { name: '{name}' }),
              isNew: news('isNew', { day: '{day}' }),
              more: news('more'),
              loading: news('loading'),
              notLoaded: news('notLoaded'),
              kinds: Object.fromEntries(kinds) as Record<string, string>,
            },
            wishes: {
              title: wishes('title'),
              about: (
                <Lead>
                  {wishes.rich('about', {
                    consents: (words) => <a href={consents}>{words}</a>,
                  })}
                </Lead>
              ),
              noEmail: wishes.rich('noEmail', { ways: (words) => <a href={ways}>{words}</a> }),
              wishes: {
                email: { items: wishes('email.items'), suggestions: wishes('email.suggestions') },
                push: { items: wishes('push.items'), suggestions: wishes('push.suggestions') },
              },
              paces: {
                at_once: wishes('paces.at_once'),
                daily: wishes('paces.daily'),
                never: wishes('paces.never'),
              },
              from: wishes('from'),
              until: wishes('until'),
              hours: wishes('hours'),
              clock: wishes('clock'),
              bulgaria: wishes('bulgaria'),
              submit: wishes('submit'),
              sending: account('sending'),
              done: wishes('done'),
              tooMany: account('tooMany'),
              failed: account('failed', { email: OUR_EMAIL }),
            },
          }}
        >
          <Lead>{t('about')}</Lead>
        </OwnNotifications>
        <p>
          <a href={addressOf('/moyat-profil', language)}>{profile('title')}</a>
        </p>
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
