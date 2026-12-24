import { createHash, createPublicKey, verify, type KeyObject } from 'node:crypto';
import type { NewPasskey, PasskeyAnswer } from '@rodnapamet/contracts';
import { z } from 'zod';

/*
 * Reads what browsers and devices say about a passkey, as in https://www.w3.org/TR/webauthn-3/ . Each
 * function answers with nothing if anything is wrong. We do not ask who has built the device, so nothing
 * is signed when a passkey is made, and there is no more to check then than what stands here.
 */

/** Where our passkeys work. No browser shows them to another site, so nobody can be tricked out of one. */
export interface PasskeySite {
  readonly id: string;
  readonly origin: string;
}

/** The name without "www", because a passkey stays with it for good. */
export function passkeySite(siteUrl: string): PasskeySite {
  const { hostname, origin } = new URL(siteUrl);
  return { id: hostname.replace(/^www\./u, ''), origin };
}

/** The numbers of the standard for the kinds of keys that we take, the best first. */
export const KEY_KINDS = [-8, -7, -257] as const;

/** What a device has made, and which question of ours it was for. */
export interface MadePasskey {
  readonly challenge: string;
  readonly credential: string;
  readonly publicKey: Uint8Array<ArrayBuffer>;
}

export function readMade(made: NewPasskey, site: PasskeySite): MadePasskey | undefined {
  const said = readSaid(made.clientDataJSON, 'webauthn.create', site);
  const device = readDevice(made.authenticatorData, site);
  const credential = device && credentialIn(device);
  const key = keyIn(Buffer.from(made.publicKey, 'base64url'));
  if (!said || !credential || !key) return undefined;
  return {
    challenge: said.challenge,
    credential,
    publicKey: Uint8Array.from(key.export({ type: 'spki', format: 'der' })),
  };
}

/** How often the device has signed, if it counts, and which question of ours it was for. */
export interface ShownPasskey {
  readonly challenge: string;
  readonly counter: number;
}

export function readShown(
  shown: PasskeyAnswer,
  publicKey: Uint8Array,
  site: PasskeySite,
): ShownPasskey | undefined {
  const said = readSaid(shown.clientDataJSON, 'webauthn.get', site);
  const device = readDevice(shown.authenticatorData, site);
  const key = keyIn(Buffer.from(publicKey));
  if (!said || !device || !key) return undefined;
  const signed = Buffer.concat([device.data, sha256(said.json)]);
  const hash = key.asymmetricKeyType === 'ed25519' ? null : 'sha256';
  const isSigned = verify(hash, signed, key, Buffer.from(shown.signature, 'base64url'));
  return isSigned ? { challenge: said.challenge, counter: device.counter } : undefined;
}

const SAID = z.object({
  type: z.string(),
  challenge: z.string(),
  origin: z.string(),
  crossOrigin: z.boolean().optional(),
});

/** The part that the browser writes. Only on our own page, and not on one that shows ours inside it. */
function readSaid(text: string, type: string, { origin }: PasskeySite) {
  const json = Buffer.from(text, 'base64url');
  const { data: said } = SAID.safeParse(attempt((): unknown => JSON.parse(json.toString())));
  if (said?.type !== type || said.origin !== origin || said.crossOrigin) return undefined;
  return { json, challenge: said.challenge };
}

/** Where things stand in what the device writes. */
const AT = { flags: 32, counter: 33, end: 37, length: 53, credential: 55 } as const;
/** Somebody has touched the device, and it knew them by a finger, a face or a code. */
const KNOWN = 0b101;
/** How many bytes the standard gives to the name of a passkey. */
const NAME = { shortest: 16, longest: 1023 } as const;

/** The part that the device writes, and later signs. */
function readDevice(text: string, { id }: PasskeySite) {
  const data = Buffer.from(text, 'base64url');
  if (data.length < AT.end || !data.subarray(0, AT.flags).equals(sha256(id))) return undefined;
  if ((data.readUInt8(AT.flags) & KNOWN) !== KNOWN) return undefined;
  return { data, counter: data.readUInt32BE(AT.counter) };
}

/** Under which name the device keeps the new passkey. */
function credentialIn({ data }: { readonly data: Buffer }): string | undefined {
  if (data.length < AT.credential) return undefined;
  const length = data.readUInt16BE(AT.length);
  const name = data.subarray(AT.credential, AT.credential + length);
  const isWhole = name.length === length && length >= NAME.shortest && length <= NAME.longest;
  return isWhole ? name.toString('base64url') : undefined;
}

/** The half of the pair that we keep. Nothing if it is of another kind, or a weak one. */
function keyIn(der: Buffer): KeyObject | undefined {
  const key = attempt(() => createPublicKey({ key: der, format: 'der', type: 'spki' }));
  const { asymmetricKeyType: kind, asymmetricKeyDetails: details } = key ?? {};
  const isGood =
    kind === 'ed25519' ||
    (kind === 'ec' && details?.namedCurve === 'prime256v1') ||
    (kind === 'rsa' && Number(details?.modulusLength) >= 2048);
  return isGood ? key : undefined;
}

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest();

/** For what strangers send us, which may be anything. */
function attempt<T>(work: () => T): T | undefined {
  try {
    return work();
  } catch {
    return undefined;
  }
}
