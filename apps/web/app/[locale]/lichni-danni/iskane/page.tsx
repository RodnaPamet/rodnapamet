import { CONTACT_LIMITS, sendDataRequest } from '@rodnapamet/contracts';
import { REQUEST_LINK_DAYS, REQUEST_SUBJECTS, REQUEST_WISHES } from '@rodnapamet/domain';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { OUR_EMAIL } from '../../../../src/contact/our-email.ts';
import { RequestForm } from '../../../../src/data-requests/RequestForm.tsx';
import { addressesFor, addressOf } from '../../../../src/shell/places.ts';
import { Shell } from '../../../../src/shell/Shell.tsx';

const HERE = '/lichni-danni/iskane';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('dataRequest');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

/** For whoever has no account but may be in somebody's tree, and for the family of the deceased. */
export default function Page() {
  const t = useTranslations('dataRequest');
  const form = useTranslations('dataRequest.form');
  const contact = useTranslations('contact.form');
  const locale = useLocale();
  const email = OUR_EMAIL;
  const count = CONTACT_LIMITS.text;
  const account = addressOf('/moyat-profil/danni', locale);
  const privacy = addressOf('/lichni-danni', locale);
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('invitation')}</Lead>
        <Lead>{t.rich('account', { link: (text) => <a href={account}>{text}</a> })}</Lead>
        <Lead>{t('identity')}</Lead>
        <Lead>{t('deceased')}</Lead>
        <Lead>{t('deadline')}</Lead>
        <noscript>
          <Alert>{contact('noScript', { email })}</Alert>
        </noscript>
        <RequestForm
          to={sendDataRequest.path}
          language={locale}
          limits={CONTACT_LIMITS}
          subjects={REQUEST_SUBJECTS.map((subject) => [subject, form(`subjects.${subject}`)])}
          wishes={REQUEST_WISHES.map((wish) => [wish, form(`wishes.${wish}`)])}
          own={{
            subject: form('subject'),
            personName: form('personName'),
            wish: form('wish'),
          }}
          texts={{
            title: t('title'),
            name: contact('name'),
            email: contact('email'),
            text: form('details'),
            textHint: form('detailsHint', { count }),
            trap: contact('trap'),
            submit: contact('submit'),
            sending: contact('sending'),
            sent: form('sent', { days: REQUEST_LINK_DAYS }),
            tooMany: form('tooMany', { email }),
            failed: form('failed', { email }),
            wrong: {
              name: contact('wrong.name'),
              personName: contact('wrong.name'),
              email: contact('wrong.email'),
              details: form('wrong.details', { count }),
              egn: contact('wrong.egn'),
            },
          }}
        />
        <p>{t.rich('use', { link: (text) => <a href={privacy}>{text}</a> })}</p>
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
