import { Refusal, type AppToAdd, type RecoveryCodes } from '@rodnapamet/contracts';
import type { SignedIn } from '@rodnapamet/db';
import { newRecoveryCode, RECOVERY_CODES } from '@rodnapamet/domain';
import { randomInt } from 'node:crypto';
import { encode } from 'uqr';
import { appAddress, keyFor, newAppSecret, openSecret, sealSecret, stepOf } from './app-code.ts';
import { refuseStale } from './fresh.ts';
import { hashTogether } from './hash.ts';
import { notify } from './notices.ts';
import { hold } from './own-account.ts';
import type { SecondStepTools } from './second-step.ts';

/** Makes the secret for an app. It is asked for only when the member has typed its first code. */
export const startApp = (
  { member: { id: memberId }, session }: SignedIn,
  { database, clock, secondStepKeys }: SecondStepTools,
): Promise<AppToAdd> =>
  database.withSystem('Make the secret of an app', async (tx) => {
    const now = clock.now();
    const { email, phone } = await hold(tx, memberId);
    await refuseStale(tx, session, now);
    await tx.authenticator.deleteMany({ where: { memberId, confirmedAt: null } });
    if ((await tx.authenticator.count({ where: { memberId } })) > 0) throw new Refusal('conflict');
    const secret = newAppSecret();
    await tx.authenticator.create({
      data: { memberId, secret: sealSecret(secret, memberId, secondStepKeys), createdAt: now },
    });
    const key = keyFor(secret);
    const address = appAddress(key, email ?? String(phone));
    return { key, address, picture: pictureOf(address) };
  });

/** One square for each dark point, as a drawing that needs no code of a stranger in the browser. */
function pictureOf(address: string): AppToAdd['picture'] {
  const { data, size } = encode(address, { border: 0 });
  const rows = data.map((row, y) => row.map((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : '')));
  return { size, path: rows.flat().join('') };
}

/** From now on nobody gets in without the app. The other devices came in before that, so they go. */
export async function confirmApp(
  { member: { id: memberId }, session }: SignedIn,
  code: string,
  { database, clock, secondStepKeys }: SecondStepTools,
): Promise<RecoveryCodes> {
  const waiting = { memberId, confirmedAt: null };
  const app = await database.withSystem('Look up a new app', (tx) =>
    tx.authenticator.findFirst({ where: waiting, select: { secret: true } }),
  );
  if (!app) throw new Refusal('not_found');
  const now = clock.now();
  const step = stepOf(openSecret(app.secret, memberId, secondStepKeys), code, now);
  if (step === undefined) throw new Refusal('bad_request', { fields: ['body.code'] });

  const { recoveryCodes, data } = await newCodes(memberId);
  await database.withSystem('Turn the second step on', async (tx) => {
    await hold(tx, memberId);
    const { count } = await tx.authenticator.updateMany({
      where: { ...waiting, secret: app.secret },
      data: { confirmedAt: now, lastStep: step },
    });
    if (count === 0) throw new Refusal('not_found');
    await tx.recoveryCode.createMany({ data });
    await tx.session.deleteMany({ where: { memberId, id: { not: session } } });
    await tx.session.updateMany({ where: { id: session }, data: { bothSteps: true } });
    await notify(tx, memberId, 'app_added', now);
  });
  return { recoveryCodes };
}

/** The recovery codes go with it. */
export const removeApp = (
  { member: { id: memberId }, session }: SignedIn,
  { database, clock }: SecondStepTools,
): Promise<void> =>
  database.withSystem('Turn the second step off', async (tx) => {
    const now = clock.now();
    await hold(tx, memberId);
    await refuseStale(tx, session, now);
    const { count } = await tx.authenticator.deleteMany({
      where: { memberId, confirmedAt: { not: null } },
    });
    if (count === 0) throw new Refusal('not_found');
    await tx.halfSession.deleteMany({ where: { memberId } });
    await notify(tx, memberId, 'app_removed', now);
  });

/** None of the old codes works after that. */
export async function renewRecoveryCodes(
  { member: { id: memberId }, session }: SignedIn,
  { database, clock }: SecondStepTools,
): Promise<RecoveryCodes> {
  const { recoveryCodes, data } = await newCodes(memberId);
  await database.withSystem('Make new recovery codes', async (tx) => {
    const now = clock.now();
    await hold(tx, memberId);
    await refuseStale(tx, session, now);
    const where = { memberId, confirmedAt: { not: null } };
    if ((await tx.authenticator.count({ where })) === 0) throw new Refusal('not_found');
    await tx.recoveryCode.deleteMany({ where: { memberId } });
    await tx.recoveryCode.createMany({ data });
    await notify(tx, memberId, 'codes_renewed', now);
  });
  return { recoveryCodes };
}

/** Takes about half a second, because each of them is hashed like a password. */
async function newCodes(memberId: string) {
  const recoveryCodes = Array.from({ length: RECOVERY_CODES }, () => newRecoveryCode(randomInt));
  const hashes = await hashTogether(recoveryCodes);
  return { recoveryCodes, data: hashes.map((hash) => ({ memberId, hash })) };
}
