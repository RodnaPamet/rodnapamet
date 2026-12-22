import { describe, expect, it } from 'vitest';
import { isSameName } from './same.ts';

describe('a name that somebody writes again', () => {
  it.each([
    ['Мария Иванова', 'Мария Иванова'],
    ['Мария Иванова', '  МАРИЯ   иванова '],
    ['Мария Иванова', 'Иванова, Мария'],
    ['Мария Иванова-Петкова', 'Мария Иванова Петкова'],
    ['Мария Иванова', 'Maria Ivanova'],
    ['Maria Ivanova', 'Мария Иванова'],
    ['Димитър Петров', 'Dimitar Petrov'],
    ['Димитър Петров', 'Dimitur Petroff'],
    ['Живко Цонев', 'Živko Conev'],
    ['Андрей', 'Андрей'.normalize('NFD')],
    ['Иванъ Бѣлчевъ', 'Иван Белчев'],
    ['Баба Роси 1', 'баба роси 1'],
    ['❤', '❤'],
  ])('is the same: "%s" and "%s"', (one, other) => {
    expect(isSameName(one, other)).toBe(true);
    expect(isSameName(other, one)).toBe(true);
  });

  it.each([
    ['Мария Иванова', 'Мария'],
    ['Мария', 'Мария Иванова'],
    ['Мария', 'Мария Мария'],
    ['Мария', 'Ана Мария Елена'],
    ['Мария', 'Марина'],
    ['Баба Роси 1', 'Баба Роси 2'],
    ['Мария', ''],
    ['❤', '☺'],
    ['❤', ''],
  ])('is another one: "%s" and "%s"', (one, other) => {
    expect(isSameName(one, other)).toBe(false);
    expect(isSameName(other, one)).toBe(false);
  });
});
