import { describe, expect, it } from 'vitest';
import { ANA, BORIS, born, event, NOTHING, TODAY, on, somebody } from '../../tests/people.ts';
import { bornBy, deathToldBy, livingStatus } from './living.ts';
import type { Doubt, LifeEvent } from './person.ts';

const statusOf = (events: readonly LifeEvent[], childrenBornBy: readonly string[] = []) =>
  livingStatus(somebody({ events }), { doubts: [], childrenBornBy }, TODAY);

const DEATH = { when: on('2001-05-06'), settlement: 'gabrovo', sources: ['item-1'] } as const;

describe('livingStatus', () => {
  it('takes everybody for living about whom nothing is known', () => {
    expect(statusOf([])).toBe('living');
    expect(statusOf([event('birth'), event('baptism'), event('migration')])).toBe('living');
  });

  it.each([
    ['110 years ago today', on('1916-12-22'), 'living'],
    ['a day earlier', on('1916-12-21'), 'deceased'],
    ['at some time before that', { latest: '1916-12-21' }, 'deceased'],
    ['at some time after 1850', { earliest: '1850-01-01' }, 'living'],
    ['in one of many years', { earliest: '1850-01-01', latest: '1917-01-01' }, 'living'],
  ])('knows that nobody lives longer than 110 years: born %s', (_, when, status) => {
    expect(statusOf([born(when)])).toBe(status);
  });

  it('believes the latest of several dates of birth', () => {
    const old = born(on('1850-01-01'));
    expect(statusOf([old, event('birth')])).toBe('deceased');
    expect(statusOf([old, born(on('1950-01-01'))])).toBe('living');
    expect(statusOf([born(on('1950-01-01')), old])).toBe('living');
    expect(statusOf([old, born({ earliest: '1800-01-01' })])).toBe('living');
  });

  it.each([
    ['95 years ago today', '1931-12-22', 'living'],
    ['a day earlier', '1931-12-21', 'deceased'],
  ])('knows that whoever has an old child has died: a child born %s', (_, childBornBy, status) => {
    expect(statusOf([], [childBornBy])).toBe(status);
    expect(statusOf([], ['1990-01-01', childBornBy, '1980-01-01'])).toBe(status);
  });

  it('pays no attention to a child who is too old to be one', () => {
    const child = '1931-12-21';
    expect(statusOf([born(on('1919-12-21'))], [child])).toBe('deceased');
    expect(statusOf([born(on('1919-12-22'))], [child])).toBe('living');
    expect(statusOf([born({ latest: '1950-01-01' })], [child])).toBe('deceased');
  });

  it('believes a death with a day, a place and a source or a second member', () => {
    expect(statusOf([event('death', DEATH)])).toBe('deceased');
    expect(statusOf([event('death', { ...DEATH, when: { latest: '2001-12-31' } })])).toBe(
      'deceased',
    );
    const confirmed = { ...DEATH, sources: [], confirmedBy: [ANA, BORIS] };
    expect(statusOf([event('death', confirmed)])).toBe('deceased');
    expect(statusOf([event('death'), event('death', DEATH)])).toBe('deceased');
    expect(statusOf([event('death', { ...DEATH, when: on('2026-12-22') })])).toBe('deceased');
    expect(statusOf([born(on('2001-05-06')), event('death', DEATH)])).toBe('deceased');
  });

  it.each<[string, readonly LifeEvent[]]>([
    ['without a source', [event('death', { ...DEATH, sources: [] })]],
    ['confirmed by its writer', [event('death', { ...DEATH, sources: [], confirmedBy: [ANA] })]],
    ['without a place', [event('death', { ...DEATH, settlement: '' })]],
    ['without a day', [event('death', { settlement: 'gabrovo', sources: ['item-1'] })]],
    ['since some day', [event('death', { ...DEATH, when: { earliest: '2001-05-06' } })]],
    ['in the future', [event('death', { ...DEATH, when: on('2026-12-23') })]],
    ['before the birth', [born(on('2001-05-07')), event('death', DEATH)]],
    ['of which only the burial is known', [event('burial', DEATH)]],
  ])('keeps a death to the family: %s', (_, events) => {
    expect(statusOf(events)).toBe('said_deceased');
  });

  it('takes a proof of something else for no proof of a death', () => {
    expect(statusOf([event('service', DEATH), event('baptism', DEATH)])).toBe('living');
  });

  it.each<Doubt>(['disputed', 'linked_living', 'reported_alive', 'unlikely'])(
    'takes somebody for living once there is a doubt: %s',
    (doubt) => {
      const person = somebody({ events: [born(on('1850-01-01')), event('death', DEATH)] });
      expect(livingStatus(person, NOTHING, TODAY)).toBe('deceased');
      expect(livingStatus(person, { ...NOTHING, doubts: [doubt] }, TODAY)).toBe('living');
    },
  );

  it('takes whoever has an account for living', () => {
    const person = somebody({ events: [event('death', DEATH)], account: BORIS });
    expect(livingStatus(person, NOTHING, TODAY)).toBe('living');
  });
});

describe('bornBy', () => {
  const lastDay = (events: readonly LifeEvent[], childrenBornBy: readonly string[] = []) =>
    bornBy(somebody({ events }), { doubts: [], childrenBornBy });

  it('is the earlier of what the record says and what the children say', () => {
    expect(lastDay([])).toBeUndefined();
    expect(lastDay([born({ earliest: '1890-01-01', latest: '1899-12-31' })])).toBe('1899-12-31');
    expect(lastDay([], ['1930-04-05', '1925-06-07', '1940-01-01'])).toBe('1913-06-07');
    expect(lastDay([born({ latest: '1912-01-01' })], ['1925-06-07'])).toBe('1912-01-01');
    expect(lastDay([born({ latest: '1914-01-01' })], ['1925-06-07'])).toBe('1913-06-07');
  });
});

describe('deathToldBy', () => {
  it('names who wrote or confirmed a death or a burial', () => {
    const events = [
      event('death', { enteredBy: 'one', confirmedBy: ['two'] }),
      event('burial', { enteredBy: 'three' }),
      event('birth', { enteredBy: 'four', confirmedBy: ['five'] }),
    ];
    expect([...deathToldBy(somebody({ events }))]).toEqual(['one', 'two', 'three']);
  });
});
