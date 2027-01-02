import { lookThrough, openLink } from '@rodnapamet/contracts';
import { Alert, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getTranslations } from 'next-intl/server';
import { MemberShell } from '../../../src/accounts/MemberShell.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { MESSAGES } from '../../../src/i18n/messages.ts';
import { knownTexts } from '../../../src/item/known.ts';
import { titleOfWhole } from '../../../src/places/names.ts';
import { withSmallStart } from '../../../src/places/whereabouts.ts';
import { SharedItem } from '../../../src/sharing/SharedItem.tsx';
import { addressOf } from '../../../src/shell/places.ts';
import { itemPage, REGIONS } from '../../../src/shell/site-map.ts';
import { unlisted } from '../../../src/shell/unlisted.ts';

const HERE = '/spodeleno';

export async function generateMetadata(): Promise<Metadata> {
  return unlisted((await getTranslations('sharedItem'))('title'));
}

/** Behind a link that a contributor has sent to somebody. What it leads to comes from the API, in their browser. */
export default function Page() {
  const t = useTranslations();
  const language = useLocale();
  const messages = MESSAGES[language];
  const { sharedItem, item, interview, records } = messages;
  const { loading, notLoaded, notYou } = sharedItem;
  const { about, warning, open, opening, incomplete, gone, own, failed, tooMany } = sharedItem;
  const { only, hint, isPublic, toPage } = sharedItem;
  return (
    <MemberShell here={HERE}>
      <Stripe tone="red" level={1}>
        {sharedItem.title}
      </Stripe>
      <Parchment>
        <noscript>
          <Alert>{t('profile.noScript', { email: OUR_EMAIL })}</Alert>
        </noscript>
        <SharedItem
          paths={{ open: openLink.path, look: lookThrough.path }}
          pages={{
            home: addressOf('/', language),
            records: addressOf('/moyat-profil/zapisi', language),
            shown: addressOf(itemPage(''), language),
          }}
          texts={{
            ...{ about, warning, open, opening, incomplete, gone, own, failed, tooMany },
            ...{ only, hint, isPublic, toPage },
            records: records.title,
            kinds: item.kinds,
            known: knownTexts(messages),
            regions: Object.fromEntries(
              REGIONS.map((region) => [region.slug, withSmallStart(titleOfWhole(t, region))]),
            ),
            // To members this site speaks as to a friend.
            reader: { ...item.reader, ...sharedItem.reader },
            listen: { ...item.listen, ...sharedItem.listen },
            questions: Object.values(interview.questions),
          }}
          missing={{
            ...{ loading, notLoaded, notYou },
            again: t('profile.again'),
            signIn: t('profile.signIn'),
          }}
          report={t.rich('sharedItem.report', {
            link: (words) => <a href={addressOf('/pishi-ni', language)}>{words}</a>,
          })}
          language={language}
        />
      </Parchment>
      <Stripe tone="red" />
    </MemberShell>
  );
}
