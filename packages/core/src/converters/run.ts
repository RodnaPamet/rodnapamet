import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { filterFor, isProcessor } from './filter.ts';

export interface Task {
  readonly program: string;
  readonly args: readonly string[];
  /** The file that it opens. It may lie anywhere, and stays as it is. */
  readonly file: string;
  /** The only folder in which it may write. */
  readonly folder: string;
  /** How long it may take. */
  readonly seconds: number;
  readonly signal: AbortSignal;
  /** Gets what it says, piece by piece. */
  readonly onOutput?: (piece: Buffer) => void;
}

/** How a program ended. "stopped": it wanted too much time, memory or space. */
export type End = 'done' | 'failed' | 'too large' | 'stopped';

export type Run = (task: Task) => Promise<End>;

/** With this code a program of our own says that something is larger than we take. */
export const TOO_LARGE = 3;

/** With these a shell, and "setpriv" too, says that there is no such program, or that it cannot be started. */
const NOT_STARTED = [126, 127];

const GIBIBYTE = 1024 ** 3;

/**
 * Starts a program that opens files of strangers, without anything of ours in its surroundings. "locked": it also
 * has no network, sees nothing but the system, our code and its folder, and has only so much memory. That needs
 * Linux and the "setpriv" of util-linux 2.41, as in the image of the worker. On a developer's computer it runs
 * as any other program.
 */
export const runner =
  ({ isLocked }: { readonly isLocked: boolean }): Run =>
  async (task) => {
    const [program = '', ...args] = isLocked ? await locked(task) : [task.program, ...task.args];
    const child = spawn(program, args, {
      cwd: task.folder,
      env: {
        PATH: '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin',
        TMPDIR: task.folder,
        HOME: task.folder,
        // The program that reads takes every processor otherwise, and is slower with them than with one.
        OMP_THREAD_LIMIT: '1',
      },
      stdio: ['ignore', 'pipe', 'ignore'],
      signal: task.signal,
      timeout: task.seconds * 1000,
      killSignal: 'SIGKILL',
    });
    child.stdout.on('data', (piece: Buffer) => task.onOutput?.(piece));
    const { promise, resolve, reject } = Promise.withResolvers<End>();
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== null && NOT_STARTED.includes(code))
        reject(new Error(`${task.program} cannot be started.`));
      else resolve(endOf(code));
    });
    return promise;
  };

function endOf(code: number | null): End {
  if (code === 0) return 'done';
  // Without a code it was killed: by us, because it took too long, or by the kernel.
  if (code === null) return 'stopped';
  return code === TOO_LARGE ? 'too large' : 'failed';
}

/** Our own code, which some of these programs are, and what it is made of. */
const CODE = path.resolve(import.meta.dirname, '../../../..');

async function locked(task: Task): Promise<readonly string[]> {
  if (!isProcessor(process.arch)) throw new Error('No program can be locked in on this processor.');
  const filter = path.join(task.folder, 'filter');
  await writeFile(filter, filterFor(process.arch));
  return commandOf(task, filter);
}

/** The program with its lock in front of it. "filter": the file with what it may not ask the kernel for. */
export function commandOf(
  { program, args, file, folder, seconds }: Omit<Task, 'signal' | 'onOutput'>,
  filter: string,
): readonly string[] {
  const may = (what: string, where: string) => [
    ...['--landlock-rule', `path-beneath:${what}:${where}`],
  ];
  return [
    // Memory that it asks for, and what one file may become. The time of the processors is the last resort if
    // the worker itself is killed and nobody looks at the clock any more.
    ...['prlimit', `--data=${2 * GIBIBYTE}`, `--fsize=${2 * GIBIBYTE}`, '--core=0'],
    ...[`--cpu=${seconds * 4}`, '--'],
    ...['setpriv', '--no-new-privs', '--landlock-access', 'fs'],
    ...['/usr', '/etc', CODE].flatMap((where) => may('execute,read-file,read-dir', where)),
    ...may('read-file', file),
    ...may('read-file,read-dir,write-file,truncate,make-reg,remove-file', folder),
    ...may('read-file,write-file', '/dev/null'),
    ...may('read-file', '/dev/urandom'),
    ...['--seccomp-filter', filter, '--', program, ...args],
  ];
}
