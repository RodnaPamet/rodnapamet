import { randomUUID } from 'node:crypto';
import type { NewsConsent, NewsWish } from '@rodnapamet/contracts';
import { hashSlipCode } from '../accounts/hash.ts';
import { askForProof, openLink, useUp, type AccountTools } from '../accounts/links.ts';
import { newsSlipOf, slipCodeFor } from '../accounts/tokens.ts';
import { refuseOtherText } from './texts.ts';

/** Anybody may give an address, so the worker writes to it first, and nothing else goes there yet. */
export const wishForNews = (wish: NewsWish, tools: AccountTools): Promise<void> =>
  askForProof({ ...wish, purpose: 'news' }, tools);

/**
 * Writes down that somebody without an account wants our news. Whoever has the link has our letter, so
 * the address is theirs. With the code in the same letter they can change their mind.
 */
export async function joinNews(
  { token, textVersion, language }: NewsConsent,
  tools: AccountTools,
): Promise<void> {
  refuseOtherText('news', language, textVersion);
  const { database, clock, linkSecret } = tools;
  const { id: proofId, email } = await openLink('news', token, tools);
  const slipId = newsSlipOf(linkSecret, email);
  const codeHash = Buffer.from(await hashSlipCode(slipCodeFor(linkSecret, slipId)));
  const now = clock.now();
  await database.withSystem('Write down who wants our news', async (tx) => {
    await useUp(tx, proofId);
    // It is there already if they have read our news before.
    const slip = { id: slipId, createdAt: now, codeHash, language };
    await tx.consentSlip.createMany({ data: slip, skipDuplicates: true });
    // Of two letters to one address, the link that is used first counts.
    if ((await tx.newsReader.count({ where: { consent: { slipId } } })) > 0) return;
    const id = randomUUID();
    const given = { purpose: 'news', textVersion, language, way: 'tap', givenAt: now } as const;
    await tx.consent.create({ data: { id, slipId, ...given } });
    await tx.newsReader.create({ data: { consentId: id, email } });
  });
}
