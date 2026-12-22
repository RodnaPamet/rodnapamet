import { z } from 'zod';
import { defineContract } from './contract.ts';

/** The process answers. Whoever restarts broken processes asks this, so it looks at nothing else. */
export const getHealth = defineContract({
  method: 'GET',
  path: '/api/v1/health',
  summary: 'Whether the process runs, and which version of the site it is',
  response: z.object({ status: z.literal('ok'), version: z.string() }),
});

/** Whoever sends visitors to this process asks this first. If a part is down the answer is a 503. */
export const getReadiness = defineContract({
  method: 'GET',
  path: '/api/v1/ready',
  summary: 'Whether the process and everything it needs can serve visitors',
  response: z.object({ status: z.literal('ready') }),
});
