import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import type { Clock } from '../clock.ts';
import {
  checkedFolder,
  checkedKey,
  checkedType,
  FileExists,
  type FileStore,
  type KeptFile,
} from '../files.ts';
import { checkedLetter, type Letter, type Post } from '../mail.ts';
import { checkedMessage, type Sms, type TextMessage } from '../sms.ts';
import { asSettings, testProviderKeys } from './providers.ts';

export { passkeySite, readMade, readShown } from '../accounts/passkey-proof.ts';
export { sealedApp, shownByApp } from './authenticator.ts';
export { memoryQuarantine, type MemoryQuarantine } from './quarantine.ts';
export { testLinks } from './links.ts';
export { recordConsents, type Heard } from './slips.ts';
export { scannerServer, testScanner } from './scanner.ts';
export { madeUpPhoto } from './photo.ts';
export { testConverters } from './converters.ts';
export {
  oldHash,
  oldSiteExport,
  oldVideosExport,
  syntheticOldUsers,
  type OldUser,
  type OldVideo,
} from './old-site.ts';
export { testPasskey, type TestPasskey, type Told } from './passkey.ts';
export { asSettings, testProviderKeys, testProviders, type Said } from './providers.ts';

/** A clock that stands still until a test moves it. */
export interface TestClock extends Clock {
  readonly advance: (milliseconds: number) => void;
}

export function testClock(start = new Date('2027-03-01T08:00:00Z')): TestClock {
  let time = start.getTime();
  return {
    now: () => new Date(time),
    advance: (milliseconds) => {
      if (milliseconds < 0) throw new Error('Time does not go back.');
      time += milliseconds;
    },
  };
}

/** Files that are gone when the test ends. */
export function memoryFiles(): FileStore {
  const files = new Map<string, KeptFile>();
  const copyOf = ({ bytes, type }: KeptFile): KeptFile => ({ bytes: Uint8Array.from(bytes), type });
  return {
    put: (key, file) =>
      promised(() => {
        if (files.has(checkedKey(key))) throw new FileExists();
        const { type } = file;
        checkedType(type);
        files.set(key, copyOf('bytes' in file ? file : { bytes: readFileSync(file.path), type }));
      }),
    read: (key) =>
      promised(() => {
        const file = files.get(checkedKey(key));
        return file && copyOf(file);
      }),
    save: (key, path) =>
      promised(() => {
        const file = files.get(checkedKey(key));
        if (!file) return undefined;
        writeFileSync(path, file.bytes, { flag: 'wx' });
        return 'done';
      }),
    remove: (key) =>
      promised(() => {
        files.delete(checkedKey(key));
      }),
    list: async function* (folder) {
      const beginning = checkedFolder(folder);
      yield* await promised(() => [...files.keys()].filter((key) => key.startsWith(beginning)));
    },
  };
}

/** Letters that a test can read and nobody receives. */
export interface MemoryPost extends Post {
  readonly letters: readonly Letter[];
}

export function memoryPost(unknownAddresses: readonly string[] = []): MemoryPost {
  const letters: Letter[] = [];
  return {
    letters,
    send: (letter) =>
      promised(() => {
        checkedLetter(letter);
        if (unknownAddresses.includes(letter.to)) return 'refused';
        letters.push(letter);
        return 'sent';
      }),
  };
}

/** Text messages that a test can read and nobody receives. */
export interface MemorySms extends Sms {
  readonly messages: readonly TextMessage[];
}

export function memorySms(): MemorySms {
  const messages: TextMessage[] = [];
  return {
    messages,
    send: (message) =>
      promised(() => {
        messages.push(checkedMessage(message));
        return 'sent';
      }),
  };
}

/** Mistakes arrive as with the real ones: later, not at the call. */
const promised = <T>(work: () => T): Promise<T> => Promise.resolve().then(work);

const PASSWORD = randomBytes(9).toString('hex');

/** On a server the site refuses a database that is on the same computer or has no password. */
export function fromElsewhere(url: string): string {
  const address = new URL(url);
  address.searchParams.set('host', address.hostname);
  address.hostname = 'db.invalid';
  address.password = PASSWORD;
  return address.href;
}

/** All settings of a server that does not exist. The passwords are new in every run. */
export const SERVER_SETTINGS = {
  NODE_ENV: 'production',
  APP_DATABASE_URL: `postgres://rodnapamet_app:${PASSWORD}@db.invalid:5432/rodnapamet`,
  SYSTEM_DATABASE_URL: `postgres://rodnapamet_system:${PASSWORD}@db.invalid:5432/rodnapamet`,
  RATE_LIMIT_SECRET: randomBytes(16).toString('hex'),
  LINK_SECRET: randomBytes(16).toString('hex'),
  SECOND_STEP_KEYS: randomBytes(16).toString('hex'),
  SITE_URL: 'https://site.invalid',
  FILES_URL: 'https://files.invalid',
  FILES_REGION: 'eu-central',
  FILES_BUCKET: 'originals',
  FILES_ACCESS_KEY_ID: 'AK-7731',
  FILES_SECRET_ACCESS_KEY: PASSWORD,
  UPLOADS: `https://files.invalid eu-central quarantine AK-7732 ${PASSWORD}`,
  DOWNLOADS: `https://files.invalid eu-central files AK-7733 ${PASSWORD}`,
  SCANNER_URL: 'tcp://scanner.invalid:3310',
  SPEECH_PROGRAM: '/usr/local/lib/speech',
  SMTP_URL: `smtps://site%40mail.invalid:${PASSWORD}%2F@mail.invalid:4650`,
  MAIL_FROM: 'RodnaPamet <letters@site.invalid>',
  TEAM_MAILBOX: 'team@site.invalid',
  STAGING_SMS_MAILBOX: 'texts@site.invalid',
  ...asSettings(testProviderKeys().keys),
} as const;
