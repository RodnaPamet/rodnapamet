import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  copierSettings,
  DEVELOPMENT,
  SettingsError,
  siteSettings,
  workerSettings,
  type Environment,
  type SiteSettings,
  type WorkerSettings,
} from '../src/settings.ts';
import { SERVER_SETTINGS } from '../src/testing/index.ts';

const ALL = SERVER_SETTINGS;
const DATABASES = ['APP_DATABASE_URL', 'SYSTEM_DATABASE_URL'] as const;
const PASSWORD = ALL.FILES_SECRET_ACCESS_KEY;
const COPIER = {
  NODE_ENV: 'production',
  BACKUP_DATABASE_URL: ALL.APP_DATABASE_URL.replace('_app:', '_backup:'),
  BACKUP_SOURCE: `https://files.invalid eu files AK-7741 ${PASSWORD}`,
  BACKUP_STORE: `https://store.invalid fr-par copies AK-7742 ${PASSWORD}`,
  BACKUP_KEY: ALL.LINK_SECRET.repeat(2),
};

const PROGRAMS: readonly [
  string,
  (environment: Environment) => SiteSettings | WorkerSettings,
  readonly (keyof typeof DEVELOPMENT)[],
][] = [
  [
    'the site',
    siteSettings,
    [...DATABASES, 'RATE_LIMIT_SECRET', 'LINK_SECRET', 'SECOND_STEP_KEYS', 'SITE_URL'],
  ],
  [
    'the worker',
    workerSettings,
    (Object.keys(DEVELOPMENT) as (keyof typeof DEVELOPMENT)[]).filter(
      (name) =>
        ![
          ...['RATE_LIMIT_SECRET', 'SECOND_STEP_KEYS', 'STAGING_SMS_MAILBOX'],
          ...['UPLOADS', 'DOWNLOADS', 'SCANNER_URL'],
        ].includes(name),
    ),
  ],
];

const problemsOf = (read: () => unknown): readonly string[] => {
  try {
    read();
  } catch (error) {
    if (error instanceof SettingsError) return error.problems;
    throw error;
  }
  return [];
};

describe.each(PROGRAMS)('%s on a server', (_, read, names) => {
  const server = Object.fromEntries(
    [...names, 'NODE_ENV' as const].map((name) => [name, ALL[name]]),
  );

  it('starts when everything is there', () => {
    expect(problemsOf(() => read(server))).toEqual([]);
  });

  describe.each(names)('without a good %s', (name) => {
    const without = Object.fromEntries(Object.entries(server).filter(([key]) => key !== name));

    it.each([
      ['is missing', without],
      ['is missing', { ...server, [name]: ' ' }],
      ['has the value for development', { ...server, [name]: DEVELOPMENT[name] }],
    ])('refuses because it %s', (problem, environment) => {
      expect(problemsOf(() => read(environment))).toEqual([`${name} ${problem}.`]);
    });

    it('refuses what somebody forgot to fill in', () => {
      const value = ALL[name].replace(/[a-z0-9-]+(>?)$/u, 'changeme-changeme-changeme-12$1');

      expect(problemsOf(() => read({ ...server, [name]: value }))).toHaveLength(1);
    });
  });

  it('names everything that is wrong at once', () => {
    expect(problemsOf(() => read({ NODE_ENV: 'production' }))).toHaveLength(names.length);
  });

  it.each([{}, { NODE_ENV: '' }, { NODE_ENV: 'staging' }])(
    'is just as strict with %j, because it cannot know',
    (environment) => {
      expect(problemsOf(() => read(environment))).toHaveLength(names.length);
    },
  );

  // Google Cloud puts the way to its database into a folder. The name of the server then means nothing.
  it('accepts a database that is reached through a folder', () => {
    const address = `${ALL.APP_DATABASE_URL}?host=/cloudsql/a-project:europe-west1:site`;
    expect(problemsOf(() => read({ ...ALL, APP_DATABASE_URL: address }))).toEqual([]);
  });
});

describe.each(PROGRAMS)('%s on the computer of a developer', (_, read) => {
  it.each(['development', 'test'])('starts without any settings in %s', (mode) => {
    expect(problemsOf(() => read({ NODE_ENV: mode }))).toEqual([]);
  });

  it('uses what it is given', () => {
    expect(read({ ...ALL, NODE_ENV: 'development' })).toEqual(read(ALL));
  });

  it('refuses what has the wrong form there as well', () => {
    const environment = { NODE_ENV: 'development', APP_DATABASE_URL: 'somewhere' };

    expect(problemsOf(() => read(environment))).toEqual([
      'APP_DATABASE_URL is not an address that begins with postgres:// or postgresql://.',
    ]);
  });
});

describe('a server', () => {
  it.each([
    ['APP_DATABASE_URL', ALL.SYSTEM_DATABASE_URL, 'is not for the role rodnapamet_app'],
    ['SYSTEM_DATABASE_URL', ALL.APP_DATABASE_URL, 'is not for the role rodnapamet_system'],
    ['APP_DATABASE_URL', 'postgres://rodnapamet_app@db.internal/a', 'has no password'],
    [
      'APP_DATABASE_URL',
      `postgres://rodnapamet_app:${PASSWORD}@localhost/a`,
      'leads to the server itself',
    ],
    [
      'APP_DATABASE_URL',
      `postgres://rodnapamet_app:${PASSWORD}@[::1]/a`,
      'leads to the server itself',
    ],
    ['FILES_URL', 'http://files.internal', 'is not encrypted'],
    ['FILES_URL', 'https://127.0.0.1', 'leads to the server itself'],
    ['SITE_URL', 'http://site.invalid', 'is not encrypted'],
    ['SMTP_URL', 'smtp://localhost', 'leads to the server itself'],
    ['SMTP_URL', 'http://mail.internal', 'is not an address that begins with smtps:// or smtp://'],
    [
      'SMTP_URL',
      'smtp://mail.internal/?tls.rejectUnauthorized=false',
      'has something after the name of the server',
    ],
    ['MAIL_FROM', 'letters@rodnapamet.test', 'is not like "Name <address>"'],
    ['MAIL_FROM', 'Родна Памет <letters>', 'is not like "Name <address>"'],
    ['TEAM_MAILBOX', 'Екип <team@site.invalid>', 'is not an e-mail address'],
  ])('refuses %s=%s', (name, value, problem) => {
    const environment = { ...ALL, [name]: value };

    expect(problemsOf(() => workerSettings(environment))).toEqual([`${name} ${problem}.`]);
  });

  it.each(['RATE_LIMIT_SECRET', 'LINK_SECRET'])('refuses a short %s', (name) => {
    expect(problemsOf(() => siteSettings({ ...ALL, [name]: PASSWORD }))).toEqual([
      `${name} is shorter than 32 characters.`,
    ]);
  });

  it('takes several keys for the apps, the newest first', () => {
    const [newer, older] = ['b'.repeat(32), 'a'.repeat(32)];
    const keysOf = (SECOND_STEP_KEYS: string) =>
      siteSettings({ ...ALL, SECOND_STEP_KEYS }).secondStepKeys;

    expect(keysOf(older)).toEqual([older]);
    expect(keysOf(`${newer} ${older}`)).toEqual([newer, older]);
    expect(problemsOf(() => keysOf(`${newer} short`))).toEqual([
      'SECOND_STEP_KEYS has a key shorter than 32 characters.',
    ]);
  });

  it('keeps everybody out who has no password, if it is a test site', () => {
    const withPassword = (STAGING_PASSWORD?: string) => () =>
      siteSettings({ ...ALL, ...(STAGING_PASSWORD !== undefined && { STAGING_PASSWORD }) });

    expect(withPassword()().stagingPassword).toBeUndefined();
    expect(withPassword(PASSWORD)().stagingPassword).toBe(PASSWORD);
    for (const bad of ['', ' ', PASSWORD.slice(0, 15), `${PASSWORD} `, `${PASSWORD}я`]) {
      expect(problemsOf(withPassword(bad))).toEqual([
        'STAGING_PASSWORD is not at least 16 plain letters, digits and signs.',
      ]);
    }
    expect(problemsOf(withPassword('changeme-changeme'))).toEqual([
      'STAGING_PASSWORD has a value that somebody forgot to fill in.',
    ]);
  });

  it('keeps everybody out while it is closed', () => {
    const closed = (CLOSED_PASSWORD: string) => () => siteSettings({ ...ALL, CLOSED_PASSWORD });
    expect(siteSettings(ALL).closedPassword).toBeUndefined();
    expect(closed(PASSWORD)().closedPassword).toBe(PASSWORD);
    expect(problemsOf(closed('short'))).toEqual([
      'CLOSED_PASSWORD is not at least 16 plain letters, digits and signs.',
    ]);
  });

  it('knows in which header the program in front of it says who asks', () => {
    const named = (CALLER_HEADER: string) => () => siteSettings({ ...ALL, CALLER_HEADER });

    expect(siteSettings(ALL).callerHeader).toBeUndefined();
    expect(named('x-caller')().callerHeader).toBe('x-caller');
    for (const bad of ['', 'X-Caller', 'x caller', '-x', 'x:']) {
      expect(problemsOf(named(bad))).toEqual([
        'CALLER_HEADER is not the name of a header in small letters.',
      ]);
    }
  });

  it('knows Google and Apple only with all of their keys', () => {
    const { GOOGLE_SIGN_IN, APPLE_SIGN_IN, ...others } = ALL;
    const [client = '', team = '', id = '', key = ''] = APPLE_SIGN_IN.split(' ');
    const otherCurve = generateKeyPairSync('ec', { namedCurve: 'P-384' }).privateKey;
    const otherKey = otherCurve.export({ format: 'der', type: 'pkcs8' }).toString('base64');

    expect(siteSettings(others).providers).toEqual({ google: undefined, apple: undefined });
    expect(siteSettings(ALL).providers).toMatchObject({
      google: {
        clientId: GOOGLE_SIGN_IN.split(' ')[0],
        clientSecret: GOOGLE_SIGN_IN.split(' ')[1],
      },
      apple: { clientId: client, teamId: team, keyId: id, privateKey: { type: 'private' } },
    });
    for (const [name, bad, problem] of [
      ['GOOGLE_SIGN_IN', '', 'is not like "client secret"'],
      ['GOOGLE_SIGN_IN', 'client', 'is not like "client secret"'],
      ['GOOGLE_SIGN_IN', 'client ', 'is not like "client secret"'],
      ['APPLE_SIGN_IN', `${client} ${team} ${key}`, 'is not like "client team key-id key"'],
      ['APPLE_SIGN_IN', `${client} ${team} ${id} key`, 'does not end with a key from Apple'],
      [
        'APPLE_SIGN_IN',
        `${client} ${team} ${id} ${otherKey}`,
        'does not end with a key from Apple',
      ],
    ] as const) {
      expect(problemsOf(() => siteSettings({ ...ALL, [name]: bad }))).toEqual([
        `${name} ${problem}.`,
      ]);
    }
  });

  it('knows where files arrive only with all parts of the setting', () => {
    const { UPLOADS, ...others } = ALL;
    const [endpoint = '', region, bucket, accessKeyId, secretAccessKey] = UPLOADS.split(' ');

    for (const read of [siteSettings, workerSettings]) {
      expect(read(others).uploads).toBeUndefined();
      expect(read(ALL).uploads).toEqual({
        endpoint,
        region,
        bucket,
        accessKeyId,
        secretAccessKey,
      });
    }
    for (const [bad, problem] of [
      ['', 'is not like "address region bucket key-id secret"'],
      [`${endpoint} eu bucket id`, 'is not like "address region bucket key-id secret"'],
      ['ftp://files.invalid eu bucket id secret', 'does not begin with an address'],
      ['files.invalid eu bucket id secret', 'does not begin with an address'],
      ['http://files.invalid eu bucket id secret', 'is not encrypted'],
      ['https://127.0.0.1 eu bucket id secret', 'leads to the server itself'],
      [DEVELOPMENT.UPLOADS, 'has the value for development'],
    ] as const) {
      expect(problemsOf(() => workerSettings({ ...ALL, UPLOADS: bad }))).toEqual([
        `UPLOADS ${problem}.`,
      ]);
    }
  });

  it('demands a scanner of whoever takes files', () => {
    const { UPLOADS, SCANNER_URL, ...others } = ALL;

    expect(workerSettings(others).scanner).toBeUndefined();
    expect(workerSettings({ ...others, SCANNER_URL }).scanner).toEqual(new URL(SCANNER_URL));
    expect(problemsOf(() => workerSettings({ ...others, UPLOADS }))).toEqual([
      'SCANNER_URL is missing, and nobody would look at what arrives at UPLOADS.',
    ]);
    // It runs beside the worker, and what they say to each other never leaves the server.
    expect(workerSettings({ ...ALL, SCANNER_URL: 'tcp://localhost:3310' }).scanner?.port).toBe(
      '3310',
    );
    for (const [bad, problem] of [
      ['', 'is not an address that begins with tcp://'],
      ['http://scanner.invalid:3310', 'is not an address that begins with tcp://'],
      ['tcp://scanner.invalid', 'does not end with the number of a port'],
      [DEVELOPMENT.SCANNER_URL, 'has the value for development'],
    ] as const) {
      expect(problemsOf(() => workerSettings({ ...ALL, SCANNER_URL: bad }))).toEqual([
        `SCANNER_URL ${problem}.`,
      ]);
    }
  });

  it('knows whether there is a program that writes down recordings', () => {
    const { SPEECH_PROGRAM, ...others } = ALL;
    expect(workerSettings(ALL).speech).toBe(SPEECH_PROGRAM);
    expect(siteSettings(ALL).isHeard).toBe(true);
    expect(workerSettings(others).speech).toBeUndefined();
    expect(siteSettings(others).isHeard).toBe(false);
    for (const bad of ['', '/', 'speech', '/usr/speech/', '/usr/my speech']) {
      expect(
        problemsOf(() => workerSettings({ ...ALL, SPEECH_PROGRAM: bad })),
        bad,
      ).toEqual(['SPEECH_PROGRAM is not the whole path of a folder.']);
    }
    // On a server the program is locked in, and would not find its own folder.
    const elsewhere = { ...ALL, SPEECH_PROGRAM: '/home/speech' };
    expect(problemsOf(() => siteSettings(elsewhere))).toEqual([
      'SPEECH_PROGRAM is not below /usr.',
    ]);
  });

  it('says what is wrong without repeating a value', () => {
    const environment = { ...ALL, RATE_LIMIT_SECRET: PASSWORD };

    expect(() => siteSettings(environment)).toThrow('docs/settings.md');
    expect(() => siteSettings(environment)).not.toThrow(PASSWORD);
  });
});

it('are all explained in docs/settings.md', () => {
  const page = readFileSync(new URL('../../../docs/settings.md', import.meta.url), 'utf8');

  const others = ['STAGING_PASSWORD', 'CLOSED_PASSWORD', 'CALLER_HEADER', 'VERSION'];
  for (const name of [...Object.keys(ALL), ...Object.keys(COPIER), ...others])
    expect(page).toContain(`| \`${name}\` `);
});

describe('the settings of whoever copies everything', () => {
  it('says where everything comes from and goes to', () => {
    expect(copierSettings(COPIER)).toEqual({
      databaseUrl: COPIER.BACKUP_DATABASE_URL,
      files: {
        ...{ endpoint: 'https://files.invalid', region: 'eu', bucket: 'files' },
        ...{ accessKeyId: 'AK-7741', secretAccessKey: PASSWORD },
      },
      store: {
        ...{ endpoint: 'https://store.invalid', region: 'fr-par', bucket: 'copies' },
        ...{ accessKeyId: 'AK-7742', secretAccessKey: PASSWORD },
      },
      key: COPIER.BACKUP_KEY,
    });
  });

  it('has no value of its own for any of them, not even on the computer of a developer', () => {
    expect(problemsOf(() => copierSettings({ NODE_ENV: 'development' }))).toEqual([
      'BACKUP_DATABASE_URL is missing.',
      'BACKUP_SOURCE is missing.',
      'BACKUP_STORE is missing.',
      'BACKUP_KEY is missing.',
    ]);
  });

  it.each([
    ['BACKUP_DATABASE_URL', ALL.SYSTEM_DATABASE_URL, 'is not for the role rodnapamet_backup'],
    ['BACKUP_SOURCE', COPIER.BACKUP_SOURCE.replace('https', 'http'), 'is not encrypted'],
    ['BACKUP_STORE', COPIER.BACKUP_STORE.replace('https', 'http'), 'is not encrypted'],
    ['BACKUP_KEY', 'easy to guess', 'is shorter than 32 characters'],
  ])('refuses a %s that could not be right', (name, value, problem) => {
    expect(problemsOf(() => copierSettings({ ...COPIER, [name]: value }))).toEqual([
      `${name} ${problem}.`,
    ]);
  });

  it('never lets the copies be made in the place of what they are copies of', () => {
    const one = { ...COPIER, BACKUP_STORE: COPIER.BACKUP_SOURCE };

    expect(problemsOf(() => copierSettings(one))).toEqual([
      'BACKUP_STORE leads to the same place as BACKUP_SOURCE.',
    ]);
  });
});

describe('the settings of the worker', () => {
  const mailOf = (url: string, NODE_ENV: string = ALL.NODE_ENV) =>
    workerSettings({ ...ALL, NODE_ENV, SMTP_URL: url }).mail;

  it('has the parts of the address of the mail server', () => {
    expect(mailOf(ALL.SMTP_URL)).toEqual({
      host: 'mail.invalid',
      port: 4650,
      encryption: 'from the start',
      user: 'site@mail.invalid',
      password: `${PASSWORD}/`,
      from: { name: 'RodnaPamet', address: 'letters@site.invalid' },
      answersTo: 'team@site.invalid',
    });
  });

  it('takes a name in Bulgarian for the letters', () => {
    expect(
      workerSettings({ ...ALL, MAIL_FROM: 'Родна Памет <letters@site.invalid>' }).mail.from,
    ).toEqual({ name: 'Родна Памет', address: 'letters@site.invalid' });
  });

  it('knows who reads what visitors write', () => {
    expect(workerSettings(ALL).teamMailbox).toBe('team@site.invalid');
  });

  it('sends text messages to a mailbox only if it is told to', () => {
    const smsMailbox = (STAGING_SMS_MAILBOX?: string, NODE_ENV = 'production') =>
      workerSettings({ ...ALL, NODE_ENV, STAGING_SMS_MAILBOX }).smsMailbox;

    expect(smsMailbox()).toBeUndefined();
    expect(smsMailbox('texts@site.invalid')).toBe('texts@site.invalid');
    expect(smsMailbox(undefined, 'development')).toBe(DEVELOPMENT.STAGING_SMS_MAILBOX);
    for (const [bad, problem] of [
      ['', 'is not an e-mail address'],
      ['me', 'is not an e-mail address'],
      [DEVELOPMENT.STAGING_SMS_MAILBOX, 'has the value for development'],
    ] as const) {
      expect(problemsOf(() => smsMailbox(bad))).toEqual([`STAGING_SMS_MAILBOX ${problem}.`]);
    }
  });

  it.each([workerSettings, siteSettings])('know the address of the site only', (settings) => {
    const { siteUrl } = settings({ ...ALL, SITE_URL: 'https://site.invalid/en/' });
    expect(siteUrl).toBe('https://site.invalid');
  });

  it('signs links with the same secret with which the site looks at them', () => {
    expect(workerSettings(ALL).linkSecret).toBe(siteSettings(ALL).linkSecret);
  });

  it('knows the usual ports', () => {
    expect(mailOf('smtp://mail.internal')).toMatchObject({ port: 587 });
    expect(mailOf('smtp://mail.internal:2587')).toMatchObject({
      port: 2587,
      encryption: 'after the greeting',
    });
    expect(mailOf('smtps://mail.internal')).toMatchObject({
      port: 465,
      encryption: 'from the start',
    });
  });

  it('goes without encryption only on one computer', () => {
    expect(mailOf('smtp://localhost:1025', 'development').encryption).toBe('none');
    expect(mailOf('smtp://mail.internal', 'development').encryption).toBe('after the greeting');
  });
});
