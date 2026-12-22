import { describe, expect, it } from 'vitest';
import { latinSpellings, toLatin } from './latin.ts';

describe('toLatin', () => {
  it.each([
    ['абвгдежзийклмнопрстуфхцчшщъюя', 'abvgdezhziyklmnoprstufhtschshshtayuya'],
    ['България', 'Bulgaria'],
    ['БЪЛГАРИЯ', 'BULGARIA'],
    ['Прабългария', 'Prabalgaria'],
    ['Българиястрой', 'Balgariyastroy'],
    ['Диян', 'Diyan'],
    ['Софийска област', 'Sofiyska oblast'],
    ['Мария Щерева', 'Maria Shtereva'],
    ['ЖЕКОВ', 'ZHEKOV'],
    ['Я. Жеков-Цанев', 'Ya. Zhekov-Tsanev'],
    ['Кьосевъ отъ Търново', 'Kyosev ot Tarnovo'],
    ['Бѣла, 1907 г.', 'Byala, 1907 g.'],
    ['Ireland', 'Ireland'],
  ])('%s is %s', (cyrillic, latin) => {
    expect(toLatin(cyrillic)).toBe(latin);
  });
});

describe('latinSpellings', () => {
  it('starts with the official one', () => {
    expect(latinSpellings('Чушков')).toEqual([
      'Chushkov',
      'Tchouchkov',
      'Tschuschkow',
      'Čuškov',
      'Chushkoff',
      'Tchouchkoff',
      'Tschuschkoff',
      'Čuškoff',
    ]);
  });

  it('finds the spellings of the diaspora', () => {
    expect(latinSpellings('Петровъ')).toContain('Petroff');
    expect(latinSpellings('Търнев')).toContain('Turnev');
    expect(latinSpellings('Кънчев')).toContain('Kunchev');
    expect(latinSpellings('Мария')).toEqual(['Maria']);
  });
});
