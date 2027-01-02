import { isEmailAddress } from '@rodnapamet/domain';
import { createPrivateKey, type KeyObject } from 'node:crypto';
import { z } from 'zod';
import type { AppKeys } from './accounts/app-code.ts';
import type { S3Options } from './files-s3.ts';
import type { SmtpOptions } from './mail-smtp.ts';
import type { AppleKeys, GoogleKeys, ProviderKeys } from './providers.ts';

/**
 * What the programs use on the computer of a developer. All of it is public, opens nothing but the
 * throwaway servers of "pnpm db:start" and "pnpm files:start", and is refused everywhere else.
 */
export const DEVELOPMENT = {
  APP_DATABASE_URL: 'postgres://rodnapamet_app@127.0.0.1:54329/rodnapamet',
  SYSTEM_DATABASE_URL: 'postgres://rodnapamet_system@127.0.0.1:54329/rodnapamet',
  RATE_LIMIT_SECRET: 'only for development, never on a server',
  LINK_SECRET: 'for links in development, never on a server',
  SECOND_STEP_KEYS: 'only-for-development-and-never-on-a-server',
  SITE_URL: 'http://localhost:3000',
  FILES_URL: 'http://127.0.0.1:54330',
  FILES_REGION: 'development',
  FILES_BUCKET: 'development',
  FILES_ACCESS_KEY_ID: 'development',
  FILES_SECRET_ACCESS_KEY: 'devonly',
  UPLOADS: 'http://127.0.0.1:54330 development quarantine development devonly',
  DOWNLOADS: 'http://127.0.0.1:54330 development development development devonly',
  SCANNER_URL: 'tcp://127.0.0.1:3310',
  SMTP_URL: 'smtp://127.0.0.1:1025',
  MAIL_FROM: 'RodnaPamet <letters@example.com>',
  TEAM_MAILBOX: 'team@example.com',
  STAGING_SMS_MAILBOX: 'texts@example.com',
} as const;

type Name = keyof typeof DEVELOPMENT | keyof typeof optional | keyof typeof copier.shape;
const DEFAULTS: Readonly<Partial<Record<Name, string>>> = DEVELOPMENT;

export type Environment = Readonly<Record<string, string | undefined>>;

/** Whoever forgets to say where a program runs gets the strict rules. */
export const isServer = (environment: Environment) =>
  !['development', 'test'].includes(environment['NODE_ENV'] ?? '');

/** Says what is wrong with the settings. It names them and never repeats what they are. */
export class SettingsError extends Error {
  override readonly name = 'SettingsError';
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      `This program does not start with these settings:\n${problems.map((problem) => `  ${problem}\n`).join('')}` +
        'They are explained in docs/settings.md. On your own computer set NODE_ENV=development.',
    );
    this.problems = problems;
  }
}

const required = z.string({ error: 'is missing' });

/** For a transformation that answers `undefined` when it can make nothing of a text. Checks behind it do not run then. */
const isRead = <T extends object>(value: T | undefined): value is T => value !== undefined;
const unlessRead = (error: string) => ({ error, abort: true });

const address = (...protocols: readonly string[]) =>
  required
    .transform((text) => {
      const url = URL.parse(text);
      return url && protocols.includes(url.protocol) && url.hostname ? url : undefined;
    })
    .refine(
      isRead,
      unlessRead(
        `is not an address that begins with ${protocols.map((name) => `${name}//`).join(' or ')}`,
      ),
    );

/** Swapped addresses would show people what only the system may see, so the role has to be right. */
const databaseFor = (role: string) =>
  address('postgres:', 'postgresql:')
    .refine((url) => url.username === role, { error: `is not for the role ${role}` })
    .transform((url) => url.href);

const databases = {
  APP_DATABASE_URL: databaseFor('rodnapamet_app'),
  SYSTEM_DATABASE_URL: databaseFor('rodnapamet_system'),
};
const databasesOf = (values: z.output<z.ZodObject<typeof databases>>) => ({
  appUrl: values.APP_DATABASE_URL,
  systemUrl: values.SYSTEM_DATABASE_URL,
});

const NO_ADDRESS = { error: 'is not an e-mail address' };

const word = z.string();
/** So many words with a space between them, because one without the others is worth nothing. */
const words = <Each extends readonly [typeof word, ...(typeof word)[]]>(
  each: Each,
  problem: string,
) =>
  required
    .refine((text) => !text.split(' ').includes(''), { error: problem })
    .transform((text) => text.split(' '))
    .pipe(z.tuple(each, { error: problem }));

/** A key from Apple as its file has it between the first and the last line, without the breaks. */
function appleKey(text: string): KeyObject | undefined {
  try {
    const key = createPrivateKey({
      key: Buffer.from(text, 'base64'),
      format: 'der',
      type: 'pkcs8',
    });
    return key.asymmetricKeyDetails?.namedCurve === 'prime256v1' ? key : undefined;
  } catch {
    return undefined;
  }
}

/** A bucket with its key. */
const storage = words(
  [word, word, word, word, word],
  'is not like "address region bucket key-id secret"',
)
  .transform(([endpoint, region, bucket, accessKeyId, secretAccessKey]): S3Options | undefined =>
    /^https?:$/u.test(URL.parse(endpoint)?.protocol ?? '')
      ? { endpoint, region, bucket, accessKeyId, secretAccessKey }
      : undefined,
  )
  .refine(isRead, unlessRead('does not begin with an address'));

/** One for everybody. Browsers do not agree on how other letters travel, so only the plain ones are allowed. */
const password = z
  .string()
  .regex(/^[!-~]{16,}$/u, { error: 'is not at least 16 plain letters, digits and signs' });

const optional = {
  STAGING_PASSWORD: password.optional(),
  CLOSED_PASSWORD: password.optional(),
  /** Google's load balancer adds its own address to the usual list, behind the visitor's. */
  CALLER_HEADER: z
    .string()
    .regex(/^[a-z][a-z0-9-]*$/u, { error: 'is not the name of a header in small letters' })
    .optional(),
  /** So that no server sends the codes of other people to a mailbox without being told to. */
  STAGING_SMS_MAILBOX: z.string().refine(isEmailAddress, NO_ADDRESS).optional(),
  GOOGLE_SIGN_IN: words([word, word], 'is not like "client secret"')
    .transform(([clientId, clientSecret]): GoogleKeys => ({ clientId, clientSecret }))
    .optional(),
  APPLE_SIGN_IN: words([word, word, word, word], 'is not like "client team key-id key"')
    .transform(([clientId, teamId, keyId, key]): AppleKeys | undefined => {
      const privateKey = appleKey(key);
      return privateKey && { clientId, teamId, keyId, privateKey };
    })
    .refine(isRead, unlessRead('does not end with a key from Apple'))
    .optional(),
  /** Apart from the storage of what has been checked, with a key that opens nothing else. */
  UPLOADS: storage.optional(),
  /** The storage of what has been checked, with a key that can only read. */
  DOWNLOADS: storage.optional(),
  SCANNER_URL: address('tcp:')
    .refine(({ port }) => port !== '', { error: 'does not end with the number of a port' })
    .optional(),
  /** The folder with the program that writes down recordings. */
  SPEECH_PROGRAM: z
    .string()
    .regex(/^\/[^\s]*[^\s/]$/u, { error: 'is not the whole path of a folder' })
    .optional(),
};

const secret = required.min(32, { error: 'is shorter than 32 characters' });

/** The first key encrypts. The others open what they have encrypted before. */
const keys = required
  .transform((text) => text.split(/\s+/u))
  .pipe(z.tuple([word], word))
  .refine((all) => all.every((key) => key.length >= 32), {
    error: 'has a key shorter than 32 characters',
  });

const { STAGING_SMS_MAILBOX, SCANNER_URL, ...optionalForSite } = optional;

const site = z.object({
  ...databases,
  ...optionalForSite,
  RATE_LIMIT_SECRET: secret,
  LINK_SECRET: secret,
  SECOND_STEP_KEYS: keys,
  SITE_URL: address('https:', 'http:'),
});

const worker = z.object({
  ...databases,
  LINK_SECRET: secret,
  SITE_URL: address('https:', 'http:'),
  FILES_URL: address('https:', 'http:'),
  FILES_REGION: required,
  FILES_BUCKET: required,
  FILES_ACCESS_KEY_ID: required,
  FILES_SECRET_ACCESS_KEY: required,
  UPLOADS: optional.UPLOADS,
  SPEECH_PROGRAM: optional.SPEECH_PROGRAM,
  SCANNER_URL,
  // More after the host could switch off checks of the mail library, so it is refused.
  SMTP_URL: address('smtps:', 'smtp:').refine(
    ({ pathname, search }) => /^\/?$/u.test(pathname + search),
    {
      error: 'has something after the name of the server',
    },
  ),
  MAIL_FROM: required
    .transform((text) => {
      const [, name, sender] = /^([^<>"\p{Cc}]+) <([^<>]+)>$/u.exec(text) ?? [];
      return name && sender && isEmailAddress(sender) ? { name, address: sender } : undefined;
    })
    .refine(isRead, unlessRead('is not like "Name <address>"')),
  TEAM_MAILBOX: required.refine(isEmailAddress, NO_ADDRESS),
  STAGING_SMS_MAILBOX,
});

/** Nobody copies anything on the computer of a developer, so none of these has a value for it. */
const copier = z.object({
  BACKUP_DATABASE_URL: databaseFor('rodnapamet_backup'),
  /** Our own files, with a key that can only read. */
  BACKUP_SOURCE: storage,
  /** The storage of the other company, with a key that takes nothing away for good. */
  BACKUP_STORE: storage,
  BACKUP_KEY: secret,
});

const isThisComputer = ({ hostname }: URL) =>
  /^(?:localhost|127\..+|0\.0\.0\.0|\[::1?\])$/u.test(hostname);

/** What is wrong with a value that has the right form but does not belong on a server. */
function problemOnServer(name: Name, value: string): string | undefined {
  const [first = ''] = value.split(' ');
  const url = URL.parse(first);
  if (value === DEFAULTS[name]) return 'has the value for development';
  if (/change.?me|placeholder|example\.(?:com|net|org)|<your|development/iu.test(value)) {
    return 'has a value that somebody forgot to fill in';
  }
  // The scanner may well live on the same server, and hears nothing that others may not hear.
  if (name !== 'SCANNER_URL' && url && isThisComputer(url)) return 'leads to the server itself';
  if (name.endsWith('_DATABASE_URL') && !url?.password) return 'has no password';
  // Programs that are locked in can read nothing else of the computer: converters/run.ts.
  if (name === 'SPEECH_PROGRAM' && !value.startsWith('/usr/')) return 'is not below /usr';
  const hasToBeEncrypted = [
    ...['FILES_URL', 'SITE_URL', 'UPLOADS', 'DOWNLOADS'],
    ...['BACKUP_SOURCE', 'BACKUP_STORE'],
  ].includes(name);
  if (hasToBeEncrypted && url?.protocol !== 'https:') {
    return 'is not encrypted';
  }
  return undefined;
}

function read<Schema extends typeof site | typeof worker | typeof copier>(
  schema: Schema,
  environment: Environment,
): z.output<Schema> {
  const strict = isServer(environment);
  const names = Object.keys(schema.shape) as Name[];
  const values = Object.fromEntries(
    names.map((name) => {
      const given = environment[name];
      // An empty setting is one that somebody forgot. Only one that may be missing stays empty and is
      // refused: without a password for staging the site is open.
      const isForgotten = given === undefined || (!(name in optional) && given.trim() === '');
      return [name, isForgotten ? (strict ? undefined : DEFAULTS[name]) : given];
    }),
  );
  const result = schema.safeParse(values);
  const problems = names.flatMap((name) => {
    const value = values[name];
    const wrongForm = result.error?.issues.find(({ path }) => path[0] === name)?.message;
    const problem = wrongForm ?? (strict && value ? problemOnServer(name, value) : undefined);
    return problem ? [`${name} ${problem}.`] : [];
  });
  if (!result.success || problems.length > 0) throw new SettingsError(problems);
  return result.data as z.output<Schema>;
}

export interface SiteSettings {
  readonly database: { readonly appUrl: string; readonly systemUrl: string };
  readonly rateLimitSecret: string;
  /** Tells whether a link comes from one of our letters. The worker has the same. */
  readonly linkSecret: string;
  /** Encrypt the secrets of the apps with which members show who they are. */
  readonly secondStepKeys: AppKeys;
  /** Where the site is, without a slash at the end. */
  readonly siteUrl: string;
  /** With which people may sign in. */
  readonly providers: ProviderKeys;
  /** Only on a site that is not for everyone. */
  readonly stagingPassword: string | undefined;
  /** Only on a site that is closed for a while, so that we can look at it before it opens again. */
  readonly closedPassword: string | undefined;
  /** In which header the program in front of the site says who asks. Without it: the usual one. */
  readonly callerHeader: string | undefined;
  /** Where files arrive. Without it nobody can send any. */
  readonly uploads: S3Options | undefined;
  /** Where the files are that pages show. Without it they show none. */
  readonly downloads: S3Options | undefined;
  /** Whether the worker has a program that writes down recordings. Without one nobody is offered it. */
  readonly isHeard: boolean;
}

/** What the site needs. It has no password for mail: the worker sends the letters. */
export function siteSettings(environment: Environment): SiteSettings {
  const values = read(site, environment);
  return {
    database: databasesOf(values),
    rateLimitSecret: values.RATE_LIMIT_SECRET,
    linkSecret: values.LINK_SECRET,
    secondStepKeys: values.SECOND_STEP_KEYS,
    siteUrl: values.SITE_URL.origin,
    providers: { google: values.GOOGLE_SIGN_IN, apple: values.APPLE_SIGN_IN },
    stagingPassword: values.STAGING_PASSWORD,
    closedPassword: values.CLOSED_PASSWORD,
    callerHeader: values.CALLER_HEADER,
    uploads: values.UPLOADS,
    downloads: values.DOWNLOADS,
    isHeard: values.SPEECH_PROGRAM !== undefined,
  };
}

export interface WorkerSettings {
  readonly database: { readonly appUrl: string; readonly systemUrl: string };
  readonly files: S3Options;
  /** Where files arrive. Without it nobody can send any. */
  readonly uploads: S3Options | undefined;
  /** Who looks for harmful programs in them. */
  readonly scanner: URL | undefined;
  /** The folder with the program that writes down recordings. Without it people write them down. */
  readonly speech: string | undefined;
  readonly mail: SmtpOptions;
  /** Where the team reads what visitors write. */
  readonly teamMailbox: string;
  /** Only on a site that is not for everyone: gets the text messages as letters. */
  readonly smsMailbox: string | undefined;
  /** Signs the links in our letters. */
  readonly linkSecret: string;
  /** To which they lead, without a slash at the end. */
  readonly siteUrl: string;
}

export function workerSettings(environment: Environment): WorkerSettings {
  const values = read(worker, environment);
  if (values.UPLOADS && !values.SCANNER_URL) {
    throw new SettingsError([
      'SCANNER_URL is missing, and nobody would look at what arrives at UPLOADS.',
    ]);
  }
  const { protocol, hostname, port, username, password } = values.SMTP_URL;
  const isEncryptedFromTheStart = protocol === 'smtps:';
  return {
    database: databasesOf(values),
    files: {
      endpoint: values.FILES_URL.href,
      region: values.FILES_REGION,
      bucket: values.FILES_BUCKET,
      accessKeyId: values.FILES_ACCESS_KEY_ID,
      secretAccessKey: values.FILES_SECRET_ACCESS_KEY,
    },
    uploads: values.UPLOADS,
    scanner: values.SCANNER_URL,
    speech: values.SPEECH_PROGRAM,
    mail: {
      host: hostname,
      port: Number(port) || (isEncryptedFromTheStart ? 465 : 587),
      encryption: isEncryptedFromTheStart
        ? 'from the start'
        : isThisComputer(values.SMTP_URL)
          ? 'none'
          : 'after the greeting',
      ...(username && {
        user: decodeURIComponent(username),
        password: decodeURIComponent(password),
      }),
      from: values.MAIL_FROM,
      answersTo: values.TEAM_MAILBOX,
    },
    teamMailbox: values.TEAM_MAILBOX,
    smsMailbox: values.STAGING_SMS_MAILBOX,
    linkSecret: values.LINK_SECRET,
    siteUrl: values.SITE_URL.origin,
  };
}

export interface CopierSettings {
  /** Opens the database as the role that reads everything and changes nothing. */
  readonly databaseUrl: string;
  readonly files: S3Options;
  readonly store: S3Options;
  /** Locks everything before it leaves us. */
  readonly key: string;
}

/** What the program needs that brings a copy of everything to another company. */
export function copierSettings(environment: Environment): CopierSettings {
  const values = read(copier, environment);
  const { BACKUP_SOURCE: files, BACKUP_STORE: store } = values;
  if (files.endpoint === store.endpoint && files.bucket === store.bucket) {
    throw new SettingsError(['BACKUP_STORE leads to the same place as BACKUP_SOURCE.']);
  }
  return { databaseUrl: values.BACKUP_DATABASE_URL, files, store, key: values.BACKUP_KEY };
}
