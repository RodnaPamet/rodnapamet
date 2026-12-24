import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import type {
  NewPasskey,
  PasskeyAnswer,
  PasskeyQuestion,
  PasskeyWish,
} from '@rodnapamet/contracts';

/** What a browser and a device say about a passkey. A test changes it to see what we do with lies. */
export interface Told {
  readonly type: string;
  readonly challenge: string;
  readonly origin: string;
  readonly crossOrigin: boolean;
  /** For which site the device has signed. */
  readonly siteId: string;
  /** Bit by bit: 1 somebody was there, 4 the device knew who, 64 a new passkey follows. */
  readonly flags: number;
  readonly counter: number;
}

export interface TestPasskey {
  readonly id: string;
  readonly made: (wish: Pick<PasskeyWish, 'rp' | 'challenge'>, lies?: Partial<Told>) => NewPasskey;
  readonly answer: (
    question: Pick<PasskeyQuestion, 'rpId' | 'challenge'>,
    lies?: Partial<Told>,
  ) => PasskeyAnswer;
}

/** A device with one passkey, and the browser through which it talks to the site. */
export function testPasskey({
  origin = 'https://site.invalid',
  name = randomBytes(16),
  keys = generateKeyPairSync('ec', { namedCurve: 'P-256' }),
} = {}): TestPasskey {
  const id = name.toString('base64url');
  return {
    id,
    made: ({ rp, challenge }, lies) => {
      const { client, device } = say({
        ...{ type: 'webauthn.create', challenge, origin, crossOrigin: false },
        ...{ siteId: rp.id, flags: 0b100_0101, counter: 0, ...lies },
      });
      const length = Buffer.alloc(2);
      length.writeUInt16BE(name.length);
      return {
        clientDataJSON: client.toString('base64url'),
        // Which make of device it is stands before the name. We do not ask, so it is 0.
        authenticatorData: Buffer.concat([device, Buffer.alloc(16), length, name]).toString(
          'base64url',
        ),
        publicKey: keys.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url'),
      };
    },
    answer: ({ rpId, challenge }, lies) => {
      const { client, device } = say({
        ...{ type: 'webauthn.get', challenge, origin, crossOrigin: false },
        ...{ siteId: rpId, flags: 0b101, counter: 0, ...lies },
      });
      const { asymmetricKeyType: kind } = keys.privateKey;
      const signed = Buffer.concat([device, sha256(client)]);
      return {
        id,
        clientDataJSON: client.toString('base64url'),
        authenticatorData: device.toString('base64url'),
        signature: sign(kind === 'ed25519' ? null : 'sha256', signed, keys.privateKey).toString(
          'base64url',
        ),
      };
    },
  };
}

function say({ siteId, flags, counter, ...client }: Told) {
  const end = Buffer.alloc(5);
  end.writeUInt8(flags);
  end.writeUInt32BE(counter, 1);
  return {
    client: Buffer.from(JSON.stringify(client)),
    device: Buffer.concat([sha256(siteId), end]),
  };
}

const sha256 = (data: Buffer | string) => createHash('sha256').update(data).digest();
