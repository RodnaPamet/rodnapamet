import { seededRandom, syntheticFamily } from '@rodnapamet/domain/testing';
import { hash } from 'bcrypt';

/** An account as the database of the old site keeps it. */
export interface OldUser {
  readonly Id: string;
  readonly EMail: string | null;
  readonly Password: string | null;
  readonly Name: string | null;
  readonly VerificationCode: string | null;
  readonly EMailVerified: string | null;
  readonly AccessLevel: string | null;
  readonly Photo: string | null;
  readonly Registered: string | null;
}

/** A hash as PHP writes it. The salt is always the same, which only a test may do. */
export async function oldHash(password: string): Promise<string> {
  const written = await hash(password, `$2b$10$${'a'.repeat(21)}u`);
  return `$2y${written.slice(3)}`;
}

/** What phpMyAdmin exports as JSON: every value is text, and other tables may be in it. */
export function oldSiteExport(users: readonly Partial<OldUser>[]): string {
  const data = users.map((user, at): OldUser => {
    const Id = String(at + 1);
    return {
      Id,
      EMail: `member${Id}@example.org`,
      Password: null,
      Name: `Member ${Id}`,
      VerificationCode: null,
      EMailVerified: '1',
      AccessLevel: '7',
      Photo: null,
      Registered: '2021-05-04 10:11:12',
      ...user,
    };
  });
  return JSON.stringify([
    { type: 'header', version: '5.1.1', comment: 'Export to JSON plugin for PHPMyAdmin' },
    { type: 'database', name: 'old_site' },
    { type: 'table', name: 'users', database: 'old_site', data },
    { type: 'table', name: 'videos', database: 'old_site', data: [{ Id: '1', User: '1' }] },
  ]);
}

/**
 * Accounts of people who never lived, with everything that can be wrong with one. The same seed gives the
 * same accounts, all with one password.
 */
export async function syntheticOldUsers(seed: number, password: string): Promise<OldUser[]> {
  const random = seededRandom(seed);
  const Password = await oldHash(password);
  const users: OldUser[] = [];
  for (const { given, family } of syntheticFamily({ seed, generations: 8 }).people) {
    const Id = String(users.length * 3 + 1);
    const before = users.at(-random.int(1, 9));
    const own = `member${Id}@example.org`;
    const EMail = random.pick<string | null>([
      own,
      ...Array.from({ length: 11 }, () => own),
      // Somebody who forgot that they had an account, or wrote the address in another way.
      before?.EMail?.toUpperCase() ?? own,
      ` ${before?.EMail ?? own} `,
      'member at example.org',
      null,
    ]);
    const day = `2021-0${random.int(1, 9)}-${random.int(10, 28)}`;
    users.push({
      Id,
      EMail,
      Password: random.chance(0.1) ? null : Password,
      Name: random.chance(0.1) ? `${given}\n`.repeat(40) : `${given} ${family}`,
      VerificationCode: String(random.int(100_000, 999_999)),
      EMailVerified: random.chance(0.2) ? '0' : '1',
      AccessLevel: '7',
      Photo: null,
      Registered: random.chance(0.05) ? '0000-00-00 00:00:00' : `${day} 10:11:12`,
    });
  }
  return users;
}
