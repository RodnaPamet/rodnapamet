import { expect, it } from 'vitest';
import { playPart, readPage, searchPages, showPage } from './published.ts';

const id = '0b6e2c1e-7a65-4c0b-9a5e-3f0d7f4f2a11';

it('asks for one page by its number, and for a picture that everybody may see', () => {
  expect(showPage.params.parse({ id, number: '12', name: 'large' })).toEqual({
    ...{ id, number: 12, name: 'large' },
  });
  for (const wrong of [{ number: '0' }, { number: '1.5' }, { number: 'one' }, { number: '1e9' }]) {
    expect(readPage.params.safeParse({ id, ...wrong }).success, wrong.number).toBe(false);
  }
  for (const name of ['original', 'sound', 'huge']) {
    expect(showPage.params.safeParse({ id, number: '1', name }).success, name).toBe(false);
  }
});

it('asks for a part of a recording by its number too', () => {
  expect(playPart.params.parse({ id, number: '2' })).toEqual({ id, number: 2 });
  for (const number of ['0', '-1', 'one'])
    expect(playPart.params.safeParse({ id, number }).success, number).toBe(false);
});

it('says whether somebody still has to read a page, who has, and whether anybody has checked it', () => {
  const answers = (answer: object) =>
    readPage.response.safeParse({
      ...{ text: '', isAwaited: false, isByProgram: false, isChecked: false },
      ...answer,
    }).success;
  expect(answers({ text: null, isAwaited: true })).toBe(true);
  expect(answers({ isChecked: true })).toBe(true);
  expect(answers({ isChecked: undefined })).toBe(false);
  expect(answers({ isByProgram: undefined })).toBe(false);
  expect(answers({ text: 'a'.repeat(100_001) })).toBe(false);
});

it('looks for a line of words, from the beginning or behind a page', () => {
  const asks = (query: object) => searchPages.query.safeParse(query);
  expect(asks({ typed: '  бял кон ', after: '12' }).data).toEqual({ typed: 'бял кон', after: 12 });
  expect(asks({ typed: 'кон' }).data).toEqual({ typed: 'кон' });
  for (const wrong of [
    {},
    { typed: ' ' },
    { typed: 'а'.repeat(101) },
    { typed: 'а', after: '0' },
  ]) {
    expect(asks(wrong).success, JSON.stringify(wrong)).toBe(false);
  }
});
