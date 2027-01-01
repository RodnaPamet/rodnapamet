// @vitest-environment jsdom
import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addresses, answer, fill, press, startAfresh } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import {
  DRAFT,
  EMPTY,
  FILE,
  ID,
  TOLD,
  WHOLE,
  choose,
  kept,
  next,
  open,
} from '../../tests/telling.tsx';

const PDF = {
  ...{ id: FILE, type: 'application/pdf', size: 9, state: 'ready' },
  ...{ views: ['original'], pages: 3, hidden: [], muted: [] },
};
const BOOK = { ...DRAFT, facts: { ...EMPTY, kind: 'book' }, files: [PDF] };
const WHOLE_BOOK = { ...WHOLE, facts: { ...TOLD, kind: 'book' }, files: [PDF] };

beforeEach(startAfresh);

const shown = () => screen.getByRole('img').getAttribute('src');
const page = (number: number) =>
  `/api/v1/archive/files/${FILE}/views/medium?page=${String(number)}`;

describe('the questions about a book', () => {
  it('are asked beside its pages, and in words that fit it', async () => {
    await open(BOOK, 'Какво е това?');
    expect(shown()).toBe(page(1));
    press('Следваща страница');
    expect(shown()).toBe(page(2));
    expect(screen.getByText('Страница 2 от 3')).toBeTruthy();

    fill(/Заглавие/u, 'Читанка за второ отделение');
    await next('От кога е?');
    fill(/с твои думи/u, '1960');
    await next('За кое място е?');
    await next('За кого се пише?');
    press('Следваща страница');
    expect(shown()).toBe(page(3));
    await next('За кого го изпращаш?');
    await choose('За мен или за моето семейство');
    await next('Чие е?');
    expect(screen.getByText(/^Да имаш книга или писмо не значи/u)).toBeTruthy();
    await choose('У мен');
    await choose('Друг човек, който е разрешил писмено да го покажем');
    fill(/Как се казва/u, 'Издателството');
    await next('Пише ли се за жив човек?');
    expect(kept()).toMatchObject({ kind: 'book', rights: 'permission' });

    await choose('Да, или може би');
    expect(screen.queryByText(/Докосни/u)).toBeNull();
    await next('Готово ли е?');
    expect(kept()).toMatchObject({ showsLiving: true, hidden: [] });
  });

  it('take its author and the people of whom it tells', async () => {
    await open(WHOLE_BOOK, 'Готово ли е?');
    press('Промени: За кого се пише?');
    fill(/Как се казва/u, 'Иван Вазов');
    await choose('Авторът');
    answer(200, {});
    press('Добави човека');
    await screen.findByText('Иван Вазов');
    fill(/Как се казва/u, 'чичо Колю');
    answer(200, {});
    press('Добави човека');
    await screen.findByText('чичо Колю');

    expect(kept().mentions.slice(1)).toMatchObject([
      { role: 'made', name: 'Иван Вазов', position: null },
      { role: 'named', name: 'чичо Колю', position: null },
    ]);
    const people = within(screen.getByRole('list', { name: 'Хора, за които се пише' }));
    expect(people.getAllByText('Авторът')).toHaveLength(1);
    expect(people.queryByRole('button', { name: /Покажи/u })).toBeNull();
  });

  it('need not know whether it tells about somebody who may be alive', async () => {
    await open(
      { ...WHOLE_BOOK, facts: { ...WHOLE_BOOK.facts, dated: null, date: null, showsLiving: null } },
      'Готово ли е?',
    );
    press('Промени: Пише ли се за жив човек?');
    await next('Готово ли е?');
    expect(kept().showsLiving).toBeNull();
  });

  it('show its first page once it is handed over, and say what goes with it', async () => {
    await open({ ...WHOLE_BOOK, state: 'in_review' }, 'Записът е при нас');
    expect(shown()).toBe(page(1));
    press('Изтрий го завинаги');
    expect(screen.getByText(/Записът и файловете в него/u)).toBeTruthy();
    answer(200, {});
    press('Изтрий го завинаги');
    expect(await screen.findByText('Записът е изтрит.')).toBeTruthy();
  });
});

describe('the words for something written', () => {
  afterEach(() => {
    vi.doUnmock('./writings.ts');
    vi.resetModules();
  });

  it('come only when they are needed, and can be asked for again', async () => {
    vi.resetModules();
    vi.doMock('./writings.ts', () => Promise.reject(new Error('no connection')));
    const { default: Page } = await import('../../app/[locale]/prinos/zapis/page.tsx');
    location.hash = `#${ID}`;
    answer(200, BOOK);
    show(<Page />);
    expect(await screen.findByText(/^Не успяхме да отворим записа/u)).toBeTruthy();

    vi.doUnmock('./writings.ts');
    press('Опитай пак');

    expect(await screen.findByRole('heading', { name: 'Какво е това?' })).toBeTruthy();
    // The item itself is there already.
    expect(addresses()).toHaveLength(1);
  });
});
