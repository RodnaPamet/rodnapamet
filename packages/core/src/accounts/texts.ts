import type { Database } from '@rodnapamet/db';
import { CODE_MINUTES } from '@rodnapamet/domain';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import type { Clock } from '../clock.ts';
import { fill } from '../fill.ts';
import type { Sms } from '../sms.ts';
import { liveSince } from './phone-code.ts';
import { codeFor } from './tokens.ts';

const TEXTS = { bg: bg.phone, en: en.phone };

export interface TextTools {
  readonly database: Pick<Database, 'withSystem'>;
  readonly sms: Sms;
  readonly clock: Clock;
  /** The codes are calculated from it. */
  readonly linkSecret: string;
  /** Telephones offer the code only on this site, so nobody types it into another by mistake. */
  readonly siteUrl: string;
}

/** Sends the code for which somebody waits. One that comes too late would only confuse. */
export async function sendPhoneCode(
  id: string,
  { database, sms, clock, linkSecret, siteUrl }: TextTools,
): Promise<void> {
  const now = clock.now();
  const call = await database.withSystem('Read who waits for a code', (tx) =>
    tx.phoneCode.findUnique({ where: { id, sentAt: null, createdAt: { gt: liveSince(now) } } }),
  );
  if (!call) return;
  const words = {
    code: codeFor(linkSecret, call),
    minutes: String(CODE_MINUTES),
    site: new URL(siteUrl).hostname,
  };
  // A number that does not exist gets no message, and needs none.
  await sms.send({
    id: `${id}.code`,
    to: call.phone,
    text: fill(TEXTS[call.language].code, words),
  });
  await database.withSystem('Note that a code is on its way', (tx) =>
    tx.phoneCode.updateMany({ where: { id }, data: { sentAt: now } }),
  );
}
