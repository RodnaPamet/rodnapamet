import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import proxy from '../proxy.ts';
import { MESSAGES } from '../src/i18n/messages.ts';
import { REGION_SLUGS } from '../src/regions.ts';

const SITE = 'https://example.test';

/** Goes where a browser would go, until there is a page or a file. */
async function follow(
  address: string,
  before: readonly number[] = [],
): Promise<{ shown: string; part: string; statuses: readonly number[] }> {
  const answer = await proxy(new NextRequest(new URL(address, SITE)));
  const next = answer.headers.get('location');
  if (next !== null && before.length < 5) {
    return follow(next, [...before, answer.status]);
  }
  const shown = new URL(answer.headers.get('x-middleware-rewrite') ?? address, SITE).pathname;
  return { shown, part: new URL(address, SITE).hash, statuses: before };
}

const forGood = [308];
const forNow = [307];

/** Every address of the first site that a person could open, save or send to somebody. */
describe('an address of the first site leads to what took its place', () => {
  it.each([
    ['/index', '/bg', ''],
    ['/index.php', '/bg', ''],
    ['/about', '/bg', ''],
    ['/beliefs', '/bg/veruyu', ''],
    ['/beliefs/', '/bg/veruyu', ''],
    ['/privacy', '/bg/lichni-danni', ''],
    ['/terms', '/bg/lichni-danni', ''],
    ['/remind', '/bg/zabravena-tayna-duma', ''],
    ['/remind/17/3f9c', '/bg/zabravena-tayna-duma', ''],
    ['/register/remind', '/bg/zabravena-tayna-duma', ''],
    ['/zone', '/bg', '#Video'],
    ['/favicon.ico', '/icon.png', ''],
  ])('%s, for good', async (old, shown, part) => {
    expect(await follow(old)).toEqual({ shown, part, statuses: forGood });
  });

  // Accounts will have pages of their own, so nobody may remember these.
  it.each([
    ['/register', '#Register'],
    ['/register/success', '#Register'],
    ['/register/verify/17/3f9c', '#Register'],
    ['/register/changed', '#Register'],
    ['/login', '#Login'],
    ['/logout', '#Login'],
    ['/welcome', '#Login'],
    ['/profile/17', '#Login'],
    ['/profile/picture', '#Login'],
    ['/relatives', '#Login'],
    ['/relatives/accept/17', '#Login'],
    ['/friends', '#Login'],
    ['/armorials', '#Login'],
    ['/pedigree', '#Login'],
    ['/admin', '#Login'],
    ['/admin/approve/17', '#Login'],
    ['/cards/post', ''],
    ['/unsubscribe', ''],
  ])('%s, until accounts exist', async (old, part) => {
    expect(await follow(old)).toEqual({ shown: '/bg', part, statuses: forNow });
  });

  it('for every region by its Bulgarian name, as the old map wrote it', async () => {
    for (const slug of REGION_SLUGS) {
      const name = MESSAGES.bg.regions[slug].replace(' (столица)', '');
      const there = { shown: `/bg/oblast/${slug}`, part: '', statuses: forGood };
      expect(await follow(`/zone/${name}`)).toEqual(there);
      expect(await follow(`/zone/${slug}`)).toEqual(there);
    }
  });

  it.each([
    ['kardjali', 'kardzhali'],
    ['Pazardjik', 'pazardzhik'],
    ['smolian', 'smolyan'],
    ['sofijska', 'sofia-oblast'],
  ])('for the region that it spelled "%s"', async (old, slug) => {
    expect((await follow(`/zone/${old}`)).shown).toBe(`/bg/oblast/${slug}`);
  });
});

it.each([
  '/zone/atlantis',
  '/zone/vidin/more',
  '/aboutus',
  '/remind/17',
  '/video/17.mp4',
  '/uploads/17.jpg',
  '/en/beliefs',
])('%s was no page of the first site, or has nothing to take its place yet', async (address) => {
  expect(await follow(address)).toMatchObject({
    shown: address.startsWith('/en') ? '/en/missing' : '/bg/missing',
    statuses: [],
  });
});
