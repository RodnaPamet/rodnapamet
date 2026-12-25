import { expect, it } from 'vitest';
import { soundOf } from '../orthography/sound.ts';
import { soundsTyped } from './typed.ts';

const today = (name: string) => soundOf(name, 'bg');

it.each([
  ['Жеравна', 'ЖЕРАВНА', 'жеравна', 'Zheravna', 'Jeravna'],
  ['Белица', 'Бѣлица', 'Belitsa', 'Belica', 'Beliza'],
  ['Ямбол', 'Ѣмбол', 'Yambol', 'qmbol'],
  ['Чипровци', 'Chiprovtsi', '4iprovci', 'Tschiprowzi'],
  ['Шумен', '6umen', 'Schumen', 'Choumen', 'Shoumen'],
  ['Търново', 'Tarnovo', 'Tyrnovo'],
  ['София', 'Sofia', 'Sofiya', 'Sophia'],
  ['Йоглав', 'Joglaw', 'Yoglav'],
  ['Шишковци', 'Schischkowzi', '6i6kovci'],
  ['Хасково', 'Haskovo', 'Xaskovo', 'Khaskovo'],
])('understands every way to write %s', (name, ...ways) => {
  for (const way of [name, ...ways]) {
    expect(soundsTyped(way), way).toContain(today(name));
  }
});

it('gives each sound once, and none for what has no letters', () => {
  const sounds = soundsTyped('Sofia');
  expect(new Set(sounds).size).toBe(sounds.length);
  expect(soundsTyped('Елена')).toEqual([today('Елена')]);
  expect(soundsTyped('')).toEqual([]);
  expect(soundsTyped(' - ')).toEqual([]);
});

it('reads letters that are written in two parts', () => {
  expect(soundsTyped('Йовковци'.normalize('NFD'))).toEqual(soundsTyped('Йовковци'));
});
