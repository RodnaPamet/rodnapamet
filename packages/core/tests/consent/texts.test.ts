import { createHash } from 'node:crypto';
import { PURPOSES } from '@rodnapamet/domain';
import { describe, expect, it } from 'vitest';
import bg from '../../messages/bg.json' with { type: 'json' };
import en from '../../messages/en.json' with { type: 'json' };
import { newestText, textOf, textToAsk } from '../../src/consent/texts.ts';

const TEXTS = { bg: bg.consent, en: en.consent };

/**
 * What each text was when we first asked in these words. Never change a line here. If a text has to be
 * different, add the new one behind it in messages, in both languages, and add its line here.
 */
const AS_ASKED = [
  'bg news 1 89d99f1175a10710',
  'bg recording 1 5ec243ca40926f13',
  'bg recording 2 a6762cf3620ba627',
  'bg named 1 7048cb873b23e078',
  'bg remembered 1 0d398fde12c109f6',
  'bg photo 1 b52e4f8fd69c9f21',
  'bg lent 1 ab5aa05d7065cbda',
  'en news 1 5eecdb4ab69db26c',
  'en recording 1 a8a0fab5a206da91',
  'en recording 2 84728680178215dc',
  'en named 1 98943cc792c35a2b',
  'en remembered 1 4ac70b0866f1ae71',
  'en photo 1 7ff731726fe0175e',
  'en lent 1 dd2f2995db2533ee',
];

const printOf = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

describe('the texts to which people agree', () => {
  it('stay for good as they were when somebody agreed to them', () => {
    const now = Object.entries(TEXTS).flatMap(([language, purposes]) =>
      Object.entries(purposes).flatMap(([purpose, texts]) =>
        texts.map((text, at) => `${language} ${purpose} ${at + 1} ${printOf(text)}`),
      ),
    );
    expect(now).toEqual(AS_ASKED);
  });

  it('are about purposes that we know, and each of them says how one can change one’s mind', () => {
    for (const purpose of Object.keys(TEXTS.bg)) expect(PURPOSES).toContain(purpose);
    for (const text of Object.values(TEXTS.bg).flat()) expect(text).toContain('по всяко време');
    for (const text of Object.values(TEXTS.en).flat()) expect(text).toContain('at any time');
  });

  it('give the last one to whoever is asked today', () => {
    expect(newestText('news', 'bg')).toEqual({ version: 1, text: bg.consent.news[0] });
    expect(textToAsk('news', 'bg')).toEqual(newestText('news', 'bg'));
    expect(newestText('photo', 'en')).toEqual({ version: 1, text: en.consent.photo[0] });
  });

  it('give none for a purpose about which we do not ask yet', () => {
    expect(newestText('analytics', 'bg')).toBeUndefined();
    expect(() => textToAsk('analytics', 'bg')).toThrow('no text yet');
    expect(textOf('analytics', 'bg', 1)).toBeUndefined();
  });

  it('are found again by their number', () => {
    expect(textOf('recording', 'bg', 1)).toBe(bg.consent.recording[0]);
    expect(textOf('recording', 'bg', 0)).toBeUndefined();
    expect(textOf('recording', 'bg', 2)).toBe(bg.consent.recording[1]);
    expect(textOf('recording', 'bg', 3)).toBeUndefined();
  });
});
