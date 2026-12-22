import { expect, it } from 'vitest';
import { fill } from '../src/fill.ts';

it('puts words in their places, and leaves braces in what somebody wrote', () => {
  expect(fill('{name}: {text}', { name: '{text}', text: 'Здравей' })).toBe('{text}: Здравей');
});

it('refuses to leave a place empty', () => {
  expect(() => fill('{name}: {text}', { name: 'Ана' })).toThrow(
    'A text has a place for "text" and gets none.',
  );
});
