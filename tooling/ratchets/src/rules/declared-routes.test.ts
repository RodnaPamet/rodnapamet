import { describe, expect, it } from 'vitest';
import { excerpts, measure } from '../../tests/memory.ts';
import { declaredRoutes } from './declared-routes.ts';

const ROUTE = 'apps/web/app/api/v1/people/route.ts';
const ACTIONS = 'apps/web/src/actions.ts';
const route = (code: string) => excerpts(declaredRoutes, { [ROUTE]: code });
const actions = (code: string) => excerpts(declaredRoutes, { [ACTIONS]: code });

describe('R3 declared routes', () => {
  it.each([
    'export async function GET() {}',
    'export const GET = () => new Response()',
    'export const POST = withAuth(handler)',
    'export const { GET, POST } = handlers',
    "export * from './handlers.ts'",
    "export * as DELETE from './handlers.ts'",
    'export let PUT',
  ])('finds %s', (code) => {
    expect(route(code)).toHaveLength(1);
  });

  it('finds each name in a list', () => {
    expect(route("import { a } from './a.ts';\nexport { a as GET, b as POST, c };")).toEqual([
      'a as GET',
      'b as POST',
    ]);
  });

  it.each([
    'export const GET = defineRoute({ contract, access, rateLimit, handler });',
    "export const dynamic = 'force-dynamic';",
    "export type { GET } from './types.ts';",
    'export interface GET {}',
    'function GET() {}',
    'export default 1;',
  ])('accepts %s', (code) => {
    expect(route(code)).toEqual([]);
  });

  it.each([
    "'use server';\nexport async function remove() {}",
    "'use server';\nexport default async function () {}",
    "'use strict';\n'use server';\nexport const remove = async () => {};",
    "'use server';\nexport default remove;",
    'export function Page() { return <form action={async () => { "use server"; }} />; }',
  ])('finds the server action in %j', (code) => {
    expect(excerpts(declaredRoutes, { 'apps/web/src/a.tsx': code })).toHaveLength(1);
  });

  it('accepts a declared server action, and functions that only run on the server', () => {
    expect(actions("'use server';\nexport const remove = defineAction({});")).toEqual([]);
    expect(actions("export function remove() { return 'use server'; }")).toEqual([]);
  });

  it('looks only at apps, and not at their tests', () => {
    const code = 'export const GET = () => 1';
    const files = {
      'packages/core/src/route.ts': code,
      'apps/web/app/route.test.ts': code,
      [ROUTE]: 'export const GET = defineRoute({}), HEAD = defineRoute({});',
    };
    expect(measure(declaredRoutes, files)).toEqual({
      inspected: 2,
      findings: [],
    });
  });
});
