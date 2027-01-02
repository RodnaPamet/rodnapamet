/// k6 runs this file, in its own engine. Node never does.
import { check } from 'k6';
import exec from 'k6/execution';
import http from 'k6/http';
import type { Answers, Order } from '../src/measure.ts';

const { site, pages, seconds, session } = JSON.parse(__ENV['ORDER'] ?? '') as Order;

/** Visitors arrive at a steady pace, however slowly the site answers, as they do in reality. */
export const options = {
  discardResponseBodies: true,
  summaryTrendStats: ['p(95)'],
  scenarios: Object.fromEntries(
    Object.entries(pages).map(([page, { perSecond }]) => [
      page,
      {
        executor: 'constant-arrival-rate',
        duration: `${seconds}s`,
        rate: perSecond,
        preAllocatedVUs: perSecond * 2,
        maxVUs: perSecond * 20,
      },
    ]),
  ),
  // They always hold. k6 keeps numbers for one page only if a threshold asks for them.
  thresholds: Object.fromEntries(
    Object.keys(pages).flatMap((page) => [
      [`http_req_duration{scenario:${page}}`, ['max>=0']],
      [`checks{scenario:${page}}`, ['rate>=0']],
    ]),
  ),
};

export default function visit(): void {
  const page = pages[exec.scenario.name];
  if (!page) throw new Error('A visit without a page.');
  const headers = {
    'accept-encoding': 'gzip, br',
    ...(page.isForMembers && { authorization: `Bearer ${session}` }),
  };
  const answer = http.get(site + page.address, { headers });
  check(answer, { expected: ({ status }) => status === (page.status ?? 200) });
}

export function handleSummary({ metrics }: Summary): { stdout: string } {
  const answers: Answers = Object.fromEntries(
    Object.keys(pages).map((page) => {
      const checks = metrics[`checks{scenario:${page}}`]?.values;
      return [
        page,
        {
          milliseconds: metrics[`http_req_duration{scenario:${page}}`]?.values['p(95)'] ?? NaN,
          right: checks?.['passes'] ?? 0,
          wrong: checks?.['fails'] ?? 0,
        },
      ];
    }),
  );
  return { stdout: JSON.stringify(answers) };
}

interface Summary {
  readonly metrics: Record<string, { values: Record<string, number> } | undefined>;
}
