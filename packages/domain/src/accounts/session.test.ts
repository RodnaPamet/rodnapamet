import { expect, it } from 'vitest';
import { deviceOf, SESSION_DAYS } from './session.ts';

const LIKE = 'AppleWebKit/537.36 (KHTML, like Gecko)';

it.each([
  [
    'Firefox, Windows',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0',
  ],
  ['Chrome, Windows', `Mozilla/5.0 (Windows NT 10.0) ${LIKE} Chrome/143.0.0.0 Safari/537.36`],
  [
    'Edge, Windows',
    `Mozilla/5.0 (Windows NT 10.0) ${LIKE} Chrome/143.0.0.0 Safari/537.36 Edg/143.0`,
  ],
  [
    'Opera, Linux',
    `Mozilla/5.0 (X11; Linux x86_64) ${LIKE} Chrome/143.0.0.0 Safari/537.36 OPR/126.0`,
  ],
  [
    'Chrome, Android',
    `Mozilla/5.0 (Linux; Android 10; K) ${LIKE} Chrome/143.0.0.0 Mobile Safari/537.36`,
  ],
  [
    'Samsung Internet, Android',
    `Mozilla/5.0 (Linux; Android 10; K) ${LIKE} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`,
  ],
  [
    'Safari, iPhone',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/26.1 Mobile/15E148 Safari/604.1',
  ],
  [
    'Chrome, iPad',
    'Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 CriOS/143.0 Mobile/15E148 Safari/604.1',
  ],
  ['Safari, Mac', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/26.1 Safari/605.1.15'],
  [
    'Chrome, ChromeOS',
    `Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) ${LIKE} Chrome/143.0.0.0 Safari/537.36`,
  ],
  ['Windows', 'Something new (Windows)'],
  ['', 'curl/8.17.0'],
  ['', ''],
])('knows %s', (name, userAgent) => {
  expect(deviceOf(userAgent)).toBe(name);
});

it('lets nobody stay for longer than the longest time', () => {
  for (const { idle, longest } of Object.values(SESSION_DAYS)) expect(idle).toBeLessThan(longest);
});
