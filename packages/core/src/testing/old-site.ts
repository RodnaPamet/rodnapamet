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

/** The accounts of the old site, and a table that is none of our business. */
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
  return exportOf({ users: data, videos: [{ Id: '1', User: '1' }] });
}

/** What phpMyAdmin exports as JSON: every value is text, and other tables may be in it. */
const exportOf = (tables: Readonly<Record<string, readonly object[]>>): string =>
  JSON.stringify([
    { type: 'header', version: '5.1.1', comment: 'Export to JSON plugin for PHPMyAdmin' },
    { type: 'database', name: 'old_site' },
    ...Object.entries(tables).map(([name, data]) => ({
      ...{ type: 'table', name, database: 'old_site', data },
    })),
  ]);

/** A recording as the database of the old site keeps it. */
export interface OldVideo {
  readonly Guid: string;
  readonly UserId: string;
  readonly VideoType: string;
  readonly Subject: string | null;
  readonly Age: string | null;
  readonly Description: string | null;
  readonly Village: string | null;
  readonly Operator: string | null;
  readonly SubType: string | null;
  readonly FileName: string | null;
  readonly AddedDate: string | null;
}

/** The recordings that the old app has sent, one a day. Nobody in them has ever lived. */
export const oldVideosExport = (videos: readonly Partial<OldVideo>[]): string =>
  exportOf({
    videos: videos.map((video, at): OldVideo => {
      const Guid = `00000000-0000-4000-8000-${String(at + 1).padStart(12, '0')}`;
      return {
        ...{ Guid, UserId: '1', VideoType: '0', Subject: 'Donka Petrova', Age: '82' },
        ...{ Description: null, Village: null, Operator: null, SubType: null },
        FileName: `video-${String(at + 1)}.mp4`,
        AddedDate: `2021-05-${String(at + 1).padStart(2, '0')} 10:11:12`,
        ...video,
      };
    }),
  });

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
