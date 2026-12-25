import { describe, expect, it } from 'vitest';
import { differenceOf, roughly, soundsIn } from '../src/names/alike.ts';
import { fromAmerican } from '../src/names/american.ts';

describe('fromAmerican', () => {
  it.each([
    ['Gorna Dzhumaya', 'Горна Джумая'],
    ['Eski-Dzhumaya', 'Ески Джумая'],
    ['Osman Pazar', 'Осман пазар'],
    ['Yeni Pazar', 'Ени пазар'],
    ['Tŭrnovo', 'Търново'],
    ['Lyeskovyets', 'Лесковец'],
    ['Shchirkovo', 'Шчирково'],
    ['Golyamo Konare', 'Голямо Конаре'],
    ['Yeni-Kyoy', 'Ени кьой'],
    ['Akkadŭnlar', 'Акадънлар'],
    ['Karaach-Kyoi', 'Караач кьой'],
    ['Khebibchevo', 'Хебибчево'],
  ])('writes %s as %s', (american, bulgarian) => {
    expect(fromAmerican(american)).toBe(bulgarian);
  });

  it.each(['Choumla', 'Philippopolis', 'Gotse Delčev', 'Rustschuk', 'Yambol’', 'Варна', 'Balık'])(
    'leaves out %s, which somebody wrote in another way',
    (name) => {
      expect(fromAmerican(name)).toBeUndefined();
    },
  );
});

describe('differenceOf', () => {
  const between = (one: string, other: string) =>
    differenceOf(soundsIn(one, 'bg'), soundsIn(other, 'bg'));

  it('is 0 for one name and 1 for two that have nothing in common', () => {
    expect(between('Гранит', 'Гранит')).toBe(0);
    expect(between('Гол', 'Река')).toBe(1);
  });

  it('counts the letters to change in the longer name', () => {
    expect(between('Габрово', 'Габрова')).toBeCloseTo(1 / 7);
    expect(between('Габрово', 'Габровско')).toBeCloseTo(2 / 9);
  });

  it('takes the words that differ most, if there are as many of them', () => {
    expect(between('Горна Митрополия', 'Долна Митрополия')).toBeCloseTo(2 / 5);
    expect(between('Голямо Конаре', 'Голямоконаре')).toBe(0);
  });

  it('finds no difference between nothing and nothing', () => {
    expect(differenceOf([''], [''])).toBe(0);
  });
});

describe('roughly', () => {
  it.each([
    [soundsIn('Лозенец', 'bg'), ['losenez']],
    [soundsIn('Шумла', 'bg'), ['choumla']],
    [soundsIn('Чифлик', 'bg'), ['tsiflik']],
    [soundsIn('Гложене', 'bg'), ['gloshenne']],
  ])('is the same for %j and %j', (bulgarian, foreign) => {
    expect(roughly(bulgarian)).toBe(roughly(foreign));
  });

  it('still tells names apart', () => {
    expect(roughly(['varna'])).not.toBe(roughly(['vratsa']));
  });
});
