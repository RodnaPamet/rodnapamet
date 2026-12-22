import { latinSpellings } from '../orthography/latin.ts';

/**
 * Whether two people wrote the same name. Capitals, accents, the order of the words and the letters of
 * another country do not matter: МАРИЯ ИВАНОВА is Ivanova, Maria. A name that lacks a word is another one.
 */
export function isSameName(one: string, other: string): boolean {
  const known = new Set(foldedForms(one));
  return foldedForms(other).some((form) => known.has(form));
}

function foldedForms(name: string): string[] {
  return latinSpellings(name.normalize('NFC')).map((spelling) => {
    const words = spelling
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => word !== '');
    // Nothing but signs is compared as it stands.
    return words.sort().join(' ') || spelling;
  });
}
