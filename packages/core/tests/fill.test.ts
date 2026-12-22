import { expect, it } from 'vitest';
import { fill } from '../src/fill.ts';

it('leaves braces alone for which there is no word, also in the words themselves', () => {
  expect(fill('{name}: {text} {other}', { name: '{text}', text: 'Здравей' })).toBe(
    '{text}: Здравей {other}',
  );
});
