import { spawn } from 'node:child_process';
import path from 'node:path';
import { text } from 'node:stream/consumers';

export interface Page {
  readonly address: string;
  /** What the site should answer, if it is not 200. */
  readonly status?: number;
  /** Only members may visit it. */
  readonly isForMembers?: boolean;
  readonly perSecond: number;
  /** The time in milliseconds within which 95 of 100 visits must be answered. */
  readonly limit: number;
}
export type Pages = Readonly<Record<string, Page>>;

export interface Order {
  readonly site: string;
  readonly pages: Pages;
  readonly seconds: number;
  /** What the browser of a member holds, for the pages that only members may visit. */
  readonly session?: string | undefined;
}

export type Answers = Readonly<
  Record<string, { readonly milliseconds: number; readonly right: number; readonly wrong: number }>
>;

export type Measure = (order: Order) => Promise<Answers>;

const SCRIPT = path.join(import.meta.dirname, '../k6/visits.ts');

/** Lets k6 visit all pages at once and says how long the answers took. */
export function measureWith(program: string): Measure {
  return async (order) => {
    const k6 = spawn(
      program,
      ['run', '--quiet', '--no-usage-report', '--env', `ORDER=${JSON.stringify(order)}`, SCRIPT],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    const ended = new Promise<number | null>((resolve, reject) => {
      k6.on('error', reject).on('close', resolve);
    });
    const [output, complaints, status] = await Promise.all([
      text(k6.stdout),
      text(k6.stderr),
      ended,
    ]);
    if (status !== 0) throw new Error(`k6 stopped with ${status}: ${complaints}`);
    const answers = JSON.parse(output) as Answers;
    check(order, answers);
    return answers;
  };
}

/** A site that answers quickly but wrongly, or that visitors gave up on, has no speed to report. */
function check({ pages, seconds }: Order, answers: Answers): void {
  for (const [page, { perSecond }] of Object.entries(pages)) {
    const { right = 0, wrong = 0 } = answers[page] ?? {};
    if (wrong > 0) throw new Error(`${page}: ${wrong} of ${wrong + right} answers were wrong.`);
    const expected = perSecond * seconds;
    if (right < expected * 0.9) {
      throw new Error(`${page}: only ${right} of ${expected} visits were answered.`);
    }
  }
}
