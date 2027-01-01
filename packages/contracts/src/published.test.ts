import { expect, it } from 'vitest';
import { readPage, showPage } from './published.ts';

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

it('says whether somebody still has to read a page, and whether anybody has checked it', () => {
  const answers = (answer: object) =>
    readPage.response.safeParse({ text: '', isAwaited: false, isChecked: false, ...answer })
      .success;
  expect(answers({ text: null, isAwaited: true })).toBe(true);
  expect(answers({ isChecked: true })).toBe(true);
  expect(answers({ isChecked: undefined })).toBe(false);
  expect(answers({ text: 'a'.repeat(100_001) })).toBe(false);
});
