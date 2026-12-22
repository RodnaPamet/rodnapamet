import { CONTACT_LIMITS, sendContactMessage } from '@rodnapamet/contracts';
import { Alert, Lead, Parchment, Stripe } from '@rodnapamet/ui';
import type { Metadata } from 'next';
import { useLocale, useTranslations } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { ContactForm } from '../../../src/contact/ContactForm.tsx';
import { OUR_EMAIL } from '../../../src/contact/our-email.ts';
import { addressesFor, addressOf } from '../../../src/shell/places.ts';
import { Shell } from '../../../src/shell/Shell.tsx';

const HERE = '/pishi-ni';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('contact');
  return { title: t('title'), alternates: addressesFor(HERE, await getLocale()) };
}

export default function Page() {
  const t = useTranslations('contact');
  const form = useTranslations('contact.form');
  const locale = useLocale();
  const email = OUR_EMAIL;
  const count = CONTACT_LIMITS.text;
  return (
    <Shell here={HERE}>
      <Stripe tone="red" level={1}>
        {t('title')}
      </Stripe>
      <Parchment>
        <Lead strong>{t('invitation')}</Lead>
        <Lead>{t.rich('answer', { mail: () => <a href={`mailto:${email}`}>{email}</a> })}</Lead>
        <noscript>
          <Alert>{form('noScript', { email })}</Alert>
        </noscript>
        <ContactForm
          to={sendContactMessage.path}
          language={locale}
          limits={CONTACT_LIMITS}
          texts={{
            title: t('title'),
            name: form('name'),
            email: form('email'),
            text: form('text'),
            textHint: form('textHint', { count }),
            trap: form('trap'),
            submit: form('submit'),
            sending: form('sending'),
            sent: form('sent'),
            tooMany: form('tooMany', { email }),
            failed: form('failed', { email }),
            wrong: {
              name: form('wrong.name'),
              email: form('wrong.email'),
              text: form('wrong.text', { count }),
              egn: form('wrong.egn'),
            },
          }}
        />
        <p>
          {t.rich('use', {
            link: (text) => <a href={addressOf('/lichni-danni', locale)}>{text}</a>,
          })}
        </p>
      </Parchment>
      <Stripe tone="red" />
    </Shell>
  );
}
