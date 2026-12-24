import { argon2, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { compare } from 'bcrypt';

/** The first choice of the OWASP Password Storage Cheat Sheet. The memory is in KiB: 46 MiB. */
const COST = { memory: 47_104, passes: 1, parallelism: 1 };
const SALT_BYTES = 16;
const HASH_BYTES = 32;

type Cost = typeof COST;

const derive = promisify(argon2);
/** The same letter can be typed in more than one way, for example й on some telephones. */
const hashWith = (password: string, salt: Buffer, cost: Cost, tagLength: number) =>
  derive('argon2id', { message: password.normalize('NFKC'), nonce: salt, tagLength, ...cost });

/** Slow on purpose, and in the format that every library for argon2 reads. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);
  return written(salt, await hashWith(password, salt, COST, HASH_BYTES));
}

/**
 * Hashes for words that belong together. They share their salt, so that one calculation tells which of
 * them somebody has typed. Chance has to make the words: two that are the same would show it.
 */
export async function hashTogether(words: readonly string[]): Promise<readonly string[]> {
  const salt = randomBytes(SALT_BYTES);
  const hashes: string[] = [];
  // One after another, because each of them needs so much memory.
  for (const word of words)
    hashes.push(written(salt, await hashWith(word, salt, COST, HASH_BYTES)));
  return hashes;
}

/** The hash of this word among those that were made together, or nothing. */
export async function whichIs(
  word: string,
  hashes: readonly string[],
): Promise<string | undefined> {
  const { salt, expected, ...cost } = read(hashes[0] ?? NOBODY);
  const hash = await hashWith(word, salt, cost, expected.length);
  return hashes.find((text) => timingSafeEqual(hash, read(text).expected));
}

/** The hash of no password at all. */
const NOBODY = written(randomBytes(SALT_BYTES), randomBytes(HASH_BYTES));

/** How the site before this one wrote its hashes: bcrypt, as PHP writes it, and always at this cost. */
const OLD = /^\$2y\$10\$[\dA-Za-z./]{53}$/u;

/** Whether the site before this one made the hash. We read those, and never write one. */
export const isOldHash = (hash: string): boolean => OLD.test(hash);

/** An old hash of no password at all. */
const OLD_NOBODY = `$2y$10$${'.'.repeat(53)}`;

/**
 * Whether it is the password. Without a hash the answer is no, after the same work as always, so
 * the time does not tell whether there is an account. For the same reason both kinds of hash are
 * calculated every time: otherwise the time would tell who had an account on the old site. The half for
 * the old ones can go when none of them is left (ADR 0023).
 */
export async function isPassword(password: string, hash: string = NOBODY): Promise<boolean> {
  const isOld = isOldHash(hash);
  const { salt, expected, ...cost } = read(isOld ? NOBODY : hash);
  const [found, isOldPassword] = await Promise.all([
    hashWith(password, salt, cost, expected.length),
    // Exactly as it was typed, because the old site did not change it either. The library knows this
    // calculation only by its other name.
    compare(password, `$2b${(isOld ? hash : OLD_NOBODY).slice(3)}`),
  ]);
  return isOld ? isOldPassword : timingSafeEqual(found, expected);
}

/**
 * For codes that stand on paper for years, so all of this stays as it is for good: with another number the
 * slips that people have at home would open nothing. The second choice of the same sheet. Everybody has
 * the same salt, because a code has to find its slip. The codes are ours and long enough to bear that.
 */
const SLIP_COST = { memory: 19_456, passes: 2, parallelism: 1 };
const SLIP_SALT = Buffer.from('rodnapamet.slip1');

export const hashSlipCode = (digits: string): Promise<Buffer> =>
  hashWith(digits, SLIP_SALT, SLIP_COST, HASH_BYTES);

function written(salt: Buffer, hash: Buffer): string {
  const { memory, passes, parallelism } = COST;
  const [saltText, hashText] = [salt, hash].map((bytes) =>
    bytes.toString('base64').replaceAll('=', ''),
  );
  return `$argon2id$v=19$m=${memory},t=${passes},p=${parallelism}$${saltText}$${hashText}`;
}

const FORMAT =
  /^\$argon2id\$v=19\$m=(?<memory>\d+),t=(?<passes>\d+),p=(?<parallelism>\d+)\$(?<salt>[\w+/]+)\$(?<hash>[\w+/]+)$/u;

function read(text: string): Cost & { readonly salt: Buffer; readonly expected: Buffer } {
  const { memory, passes, parallelism, salt = '', hash = '' } = FORMAT.exec(text)?.groups ?? {};
  if (!hash) throw new Error('This is not a hash that we have written.');
  return {
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    salt: Buffer.from(salt, 'base64'),
    expected: Buffer.from(hash, 'base64'),
  };
}
