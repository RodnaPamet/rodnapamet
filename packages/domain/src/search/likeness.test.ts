import * as fc from 'fast-check';
import { expect, it } from 'vitest';
import { bonesOf, mistakesBetween, withoutOne } from './likeness.ts';

it.each([
  ['blagoevgrad', 'plkfkrt'],
  ['blaguvgrad', 'plkfkrt'],
  ['elena', 'aln'],
  ['ruse', 'rs'],
  ['ilina', 'aln'],
  ['koprivshtitsa', 'kprfxts'],
  ['koprivchitsa', 'kprfxts'],
  ['dzhebel', 'xpl'],
  ['zheravna', 'xrfn'],
  ['sozopol', 'sspl'],
])('leaves of %s only %s', (sound, bones) => {
  expect(bonesOf(sound)).toBe(bones);
});

it('leaves out each letter once, and nothing of a short name', () => {
  expect(withoutOne('ruse')).toEqual(['ruse', 'use', 'rse', 'rue', 'rus']);
  expect(withoutOne('aaaa')).toEqual(['aaaa', 'aaa']);
  expect(withoutOne('lom')).toEqual(['lom']);
});

it.each([
  ['', '', 0],
  ['', 'lom', 3],
  ['lom', '', 3],
  ['varna', 'varna', 0],
  ['varna', 'vrana', 1],
  ['varna', 'varn', 1],
  ['varna', 'barna', 1],
  ['varna', 'vaarna', 1],
  ['varna', 'burgas', 4],
  ['pleven', 'plvne', 2],
  ['abcd', 'badc', 2],
  ['ab', 'ca', 2],
  ['ba', 'ac', 2],
])('counts between "%s" and "%s" %i mistakes', (one, other, mistakes) => {
  expect(mistakesBetween(one, other)).toBe(mistakes);
  expect(mistakesBetween(other, one)).toBe(mistakes);
});

it('finds every name with one mistake by what they have in common', async () => {
  const letters = 'aeioubdklmnrst';
  const letter = fc.constantFrom(...letters);
  const name = fc.array(letter, { minLength: 5, maxLength: 12 }).map((all) => all.join(''));
  await fc.assert(
    fc.property(name, fc.nat(), letter, fc.nat(3), (sound, where, other, kind) => {
      const at = where % (sound.length - 1);
      const [one = '', two = ''] = sound.slice(at);
      const wrong =
        sound.slice(0, at) +
        ([two, other + one + two, other + two, two + one][kind] ?? '') +
        sound.slice(at + 2);
      expect(mistakesBetween(sound, wrong)).toBeLessThanOrEqual(1);
      const ways = new Set(withoutOne(wrong));
      expect(withoutOne(sound).some((way) => ways.has(way))).toBe(true);
    }),
  );
});
