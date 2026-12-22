import { isHTTPAccessFallbackError } from 'next/dist/client/components/http-access-fallback/http-access-fallback';
import { expect, it } from 'vitest';
import { visit } from '../../tests/root-params.ts';
import { MESSAGES } from './messages.ts';
import request from './request.ts';
import { routing } from './routing.ts';

/** The address says it all, so nothing is passed on. */
const NOTHING = {} as Parameters<typeof request>[0];

it.each(routing.locales)('a page in %s gets its own texts', async (locale) => {
  visit(locale);
  expect(await request(NOTHING)).toMatchObject({ locale, messages: MESSAGES[locale] });
});

it.each(['de', undefined])('there is no page in %s', async (locale) => {
  visit(locale);
  await expect(request(NOTHING)).rejects.toSatisfy(isHTTPAccessFallbackError);
});
