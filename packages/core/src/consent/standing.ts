import { Refusal, type OpenedSlip, type StandingConsent } from '@rodnapamet/contracts';
import type { SystemTransaction, ViewerTransaction } from '@rodnapamet/db';
import type { Member, Purpose } from '@rodnapamet/domain';
import type { ConsentTools } from './slip.ts';
import { hashOf, ofMember } from './take-back.ts';
import { textOf } from './texts.ts';

type Tools = Pick<ConsentTools, 'database'>;

/** What a member agrees to today, also if they asked for our news before they had the account. */
export const consentsOf = (member: Member, { database }: Tools): Promise<StandingConsent[]> =>
  database.withViewer(member, async (tx) => {
    const { id } = member;
    const own = await tx.member.findUnique({ where: { id }, select: { email: true } });
    return standing(tx, ofMember(id, own?.email ?? null));
  });

/** What somebody without an account agrees to today, for whoever has the code on their slip. */
export async function openSlip(code: string, { database }: Tools): Promise<OpenedSlip> {
  const codeHash = await hashOf(code);
  return database.withSystem('Read what somebody has agreed to', async (tx) => {
    const slip = await tx.consentSlip.findUnique({
      where: { codeHash },
      select: { language: true },
    });
    if (!slip) throw new Refusal('not_found');
    return { language: slip.language, consents: await standing(tx, { slip: { codeHash } }) };
  });
}

/**
 * Apps that are older than a purpose know nothing of it. For what somebody else brings they hear "photo", and the text says
 * the rest.
 */
const known = (purpose: Purpose): StandingConsent['purpose'] =>
  purpose === 'lent' ? 'photo' : purpose;

/** More than this nobody can read. The older ones appear once some of these are taken back. */
const MOST = 100;

/** How we know whose a consent is: by the account, the slip or the address to which our news go. */
export type Whose =
  | ReturnType<typeof ofMember>
  | { readonly slip: { readonly codeHash: Uint8Array<ArrayBuffer> } }
  | { readonly newsReader: { readonly email: string } };

/** What has not been taken back, the latest first. */
export async function standing(
  tx: ViewerTransaction | SystemTransaction,
  whose: Whose,
): Promise<StandingConsent[]> {
  const rows = await tx.consent.findMany({
    where: { ...whose, withdrawal: null },
    select: {
      id: true,
      purpose: true,
      textVersion: true,
      language: true,
      way: true,
      givenAt: true,
    },
    orderBy: [{ givenAt: 'desc' }, { id: 'asc' }],
    take: MOST,
  });
  return rows.map(({ textVersion, givenAt, ...consent }) => {
    const text = textOf(consent.purpose, consent.language, textVersion);
    if (text === undefined)
      throw new Error(`Consent ${consent.id} has a text that we do not know.`);
    const purpose = known(consent.purpose);
    return { ...consent, purpose, text, givenAt: givenAt.toISOString() };
  });
}
