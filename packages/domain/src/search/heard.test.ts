import { describe, expect, it } from 'vitest';
import { heardAs, isHeard } from './heard.ts';

const meet = (typed: string, written: string): boolean =>
  heardAs(typed).some((sound) => heardAs(written).includes(sound));

describe('a word as it sounds', () => {
  it.each([
    ['Ivanova', 'Иванова'],
    ['Ivanov', 'Иванова'],
    ['Ivanova', 'Иванов'],
    ['Ivanovi', 'Иванов'],
    ['Petroff', 'Петров'],
    ['Petkoff', 'Петкова'],
    ['Zografska', 'Зографски'],
    ['Dimitar', 'Димитър'],
    ['Dimitur', 'Димитър'],
    ['Ilia', 'Илия'],
    ['Iliya', 'Илия'],
    ['Ilija', 'Илия'],
    ['Stoianoff', 'Стоянов'],
    ['Tzvetkov', 'Цветков'],
    ['Kovachevitsa', 'Ковачевица'],
    ['Ковачевица', 'Kovatchevitza'],
    ['Čakalov', 'Чакалов'],
  ])('%s is %s', (typed, written) => {
    expect(meet(typed, written)).toBe(true);
  });

  it.each([
    ['Ivanov', 'Иван'],
    ['Petrov', 'Петков'],
    ['Ana', 'Ангел'],
    ['Maria', 'Марин'],
  ])('%s is not %s', (typed, written) => {
    expect(meet(typed, written)).toBe(false);
  });

  it('is nothing for what is no name', () => {
    expect(heardAs('1903')).toEqual([]);
    expect(heardAs('Ιωάννης')).toEqual([]);
    expect(heardAs('ь')).toEqual([]);
  });

  it('is never taken for a word', () => {
    expect(heardAs('Иванова').every(isHeard)).toBe(true);
    expect(isHeard('иванов')).toBe(false);
  });
});
