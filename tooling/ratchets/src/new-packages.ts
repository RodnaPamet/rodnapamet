import { parse } from 'yaml';

const LOCK_FILE = 'pnpm-lock.yaml';
const SETTINGS = 'pnpm-workspace.yaml';
const MINUTE = 60_000;
const AT_ONCE = 20;

/** When each version of a package appeared, by version. */
export type AskForDates = (name: string) => Promise<Readonly<Record<string, string>>>;

interface NewPackagesOptions {
  /** The text of a file as it is now. */
  readonly read: (file: string) => string;
  /** The text of a file before the change. */
  readonly readBefore: (file: string) => string | undefined;
  readonly askForDates: AskForDates;
  readonly now: Date;
  readonly print: (line: string) => void;
}

interface Settings {
  readonly minimumReleaseAge?: number;
  readonly minimumReleaseAgeExclude?: readonly string[];
}

interface LockFile {
  readonly packages?: Readonly<Record<string, { readonly resolution?: object }>>;
}

const packagesOf = (text = '') => (parse(text) as LockFile | null)?.packages ?? {};

/** "@scope/name@1.2.3" is version 1.2.3 of @scope/name. */
function split(id: string): readonly [name: string, version: string] {
  const at = id.lastIndexOf('@');
  return [id.slice(0, at), id.slice(at + 1)];
}

/** What is wrong with a package that the lock file now names, or undefined. */
async function problemWith(
  id: string,
  resolution: object,
  { askForDates, now, minutes }: { askForDates: AskForDates; now: Date; minutes: number },
): Promise<string | undefined> {
  // A package from npm is known by its checksum alone. Anything else is an address of somebody's choice.
  if (Object.keys(resolution).join() !== 'integrity') return `${id} does not come from npm.`;
  const [name, version] = split(id);
  const date = (await askForDates(name))[version];
  if (date === undefined) return `${id} is unknown to npm.`;
  const age = Math.floor((now.getTime() - Date.parse(date)) / MINUTE);
  return age >= minutes ? undefined : `${id} is ${age} minutes old, and must be ${minutes}.`;
}

/**
 * pnpm refuses versions that are too young, but only while it chooses them. A lock file that already
 * names such a version is installed without a question, so this looks at every package that a change
 * brings into it. Returns the exit code.
 */
export async function checkNewPackages(options: NewPackagesOptions): Promise<0 | 1> {
  const { read, readBefore, askForDates, now, print } = options;
  // The age as it was before: a change may not lower the limit for itself.
  const { minimumReleaseAge: minutes } = parse(readBefore(SETTINGS) ?? '{}') as Settings;
  if (!minutes) throw new Error(`${SETTINGS} had no minimumReleaseAge.`);
  const { minimumReleaseAgeExclude: exceptions = [] } = parse(read(SETTINGS)) as Settings;

  const known = packagesOf(readBefore(LOCK_FILE));
  const added = Object.entries(packagesOf(read(LOCK_FILE))).filter(
    ([id]) => !(id in known) && !exceptions.includes(id),
  );
  const problems: string[] = [];
  for (let start = 0; start < added.length; start += AT_ONCE) {
    const found = await Promise.all(
      added
        .slice(start, start + AT_ONCE)
        .map(([id, { resolution = {} }]) =>
          problemWith(id, resolution, { askForDates, now, minutes }),
        ),
    );
    problems.push(...found.filter((problem) => problem !== undefined));
  }
  for (const problem of problems) print(problem);
  print(`${added.length} new packages, ${problems.length} problems.`);
  return problems.length > 0 ? 1 : 0;
}

/** Asks the public registry, which pnpm installs from as well. */
export async function askNpm(name: string): Promise<Readonly<Record<string, string>>> {
  const answer = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2f')}`);
  if (answer.status === 404) return {};
  if (!answer.ok) throw new Error(`npm answered ${answer.status} about ${name}.`);
  return ((await answer.json()) as { time?: Record<string, string> }).time ?? {};
}
