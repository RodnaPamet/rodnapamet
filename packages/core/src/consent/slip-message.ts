import type { Database } from '@rodnapamet/db';
import { writeSlipCode } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { fill } from '../fill.ts';
import type { Sms } from '../sms.ts';
import { codeOf } from './slip.ts';

const TEXTS = { bg: bg.slip, en: en.slip };

/** Where a code is typed. The page is in apps/web, whose tests compare the address with this one. */
export const SLIP_PAGES = { bg: '/ottegli-saglasie', en: '/en/withdraw-consent' };

export interface SlipMessageTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly sms: Sms;
  readonly linkSecret: string;
  readonly siteUrl: string;
}

/** Sends the code of a slip to the telephone that somebody gave for that, and forgets the telephone. */
export async function sendSlip(id: string, tools: SlipMessageTools): Promise<void> {
  const { database, sms, linkSecret, siteUrl } = tools;
  const slip = await database.withSystem('Read who waits for the code of a slip', (tx) =>
    tx.consentSlip.findUnique({ where: { id } }),
  );
  // Without a telephone it has been sent already, or it is a day old and nobody waits any more.
  if (!slip?.phone) return;
  const { phone: to, language } = slip;
  const code = writeSlipCode(await codeOf(slip, linkSecret));
  const page = `${siteUrl}${SLIP_PAGES[language]}`;
  await sms.send({ id: `${id}.slip`, to, text: fill(TEXTS[language].made, { code, page }) });
  await database.withSystem('Forget the telephone of a slip', (tx) =>
    tx.consentSlip.updateMany({ where: { id }, data: { phone: null } }),
  );
}
