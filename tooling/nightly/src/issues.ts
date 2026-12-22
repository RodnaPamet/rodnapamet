import type { Finding } from './findings.ts';

export const DAYS_TO_FIX = 14;
const DAY = 24 * 60 * 60 * 1000;
const ROBOT = 'github-actions[bot]';

export interface GitHub {
  /** Address of the interface, without a slash at the end. */
  readonly api: string;
  /** Like "owner/name". */
  readonly repository: string;
  readonly token: string;
}

interface Issue {
  readonly number: number;
  readonly body: string | null;
  readonly created_at: string;
  readonly user: { readonly login: string } | null;
}

/**
 * Keeps one open issue for each finding, closes the issues of those that are gone, and returns the
 * lines to print about findings that have waited too long.
 */
export async function keepIssues(
  github: GitHub,
  findings: readonly Finding[],
  now: Date,
): Promise<string[]> {
  const issues = await openIssues(github);
  const overdue: string[] = [];

  for (const { key, title, text } of findings) {
    const issue = issues.get(key);
    if (!issue) {
      const until = day(new Date(now.getTime() + DAYS_TO_FIX * DAY));
      const body = [
        text,
        '',
        `Please fix this by ${until}. After that day the nightly run fails until it is done.`,
        'This issue closes by itself as soon as the problem is gone.',
        '',
        `<!-- nightly: ${key} -->`,
      ].join('\n');
      await ask(github, 'POST', '/issues', { title, body });
    } else if (now.getTime() - Date.parse(issue.created_at) > DAYS_TO_FIX * DAY) {
      overdue.push(`#${issue.number} has been open since ${issue.created_at}: ${title}`);
    }
  }

  const current = new Set(findings.map(({ key }) => key));
  for (const [key, { number }] of issues) {
    if (!current.has(key)) await ask(github, 'PATCH', `/issues/${number}`, { state: 'closed' });
  }
  return overdue;
}

const day = (date: Date) =>
  date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

/** Anybody can write an issue with such a mark. Only those of the nightly run count. */
async function openIssues(github: GitHub): Promise<Map<string, Issue>> {
  const query = new URLSearchParams({ state: 'open', creator: ROBOT, per_page: '100' });
  const issues = (await ask(github, 'GET', `/issues?${query.toString()}`)) as readonly Issue[];
  return new Map(
    issues.flatMap((issue) => {
      const [, key] = /^<!-- nightly: (.+) -->$/mu.exec(issue.body ?? '') ?? [];
      return key && issue.user?.login === ROBOT ? [[key, issue]] : [];
    }),
  );
}

async function ask(github: GitHub, method: string, path: string, body?: object): Promise<unknown> {
  const answer = await fetch(`${github.api}/repos/${github.repository}${path}`, {
    method,
    headers: {
      accept: 'application/vnd.github+json',
      authorization: `Bearer ${github.token}`,
      'x-github-api-version': '2022-11-28',
    },
    ...(body && { body: JSON.stringify(body) }),
  });
  if (!answer.ok) throw new Error(`${method} ${path}: GitHub answered with ${answer.status}.`);
  return answer.json();
}
