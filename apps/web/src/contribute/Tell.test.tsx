// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Page from '../../app/[locale]/prinos/zapis/page.tsx';
import { answer, fill, press, startAfresh } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import {
  DRAFT,
  EMPTY,
  ID,
  FILE,
  TOLD,
  WHOLE,
  choose,
  kept,
  next,
  open,
} from '../../tests/telling.tsx';

beforeEach(startAfresh);

describe('the questions about a photograph', () => {
  it('come one after another, and each answer is kept before the next', async () => {
    await open(DRAFT, 'Какво се вижда?');
    expect(screen.getByRole('img').getAttribute('src')).toBe(
      `/api/v1/archive/files/${FILE}/views/medium`,
    );
    expect(screen.getByText('Въпрос 1 от 7')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Назад' })).toBeNull();

    fill(/Кратко заглавие/u, 'Жътва край реката');
    await next('Кога е било?');
    expect(kept()).toEqual({
      ...{ ...EMPTY, title: 'Жътва край реката' },
      ...{ giver: null, mentions: [], hidden: [] },
    });

    fill(/с твои думи/u, 'около 1935');
    expect(screen.getByText('Разбираме го така: около 1935 г.')).toBeTruthy();
    await next('Къде е било?');
    expect(kept()).toMatchObject({
      ...{ dated: 'около 1935', date: { edtf: '1935~', calendar: null } },
    });

    await next('Кой е на снимката?');
    expect(kept()).toMatchObject({ settlements: [] });
    fill(/Как се казва/u, 'баба Гана');
    fill(/Починала или починал/u, '1951');
    answer(200, {});
    press('Добави човека');
    const people = await screen.findByRole('list', { name: 'Хора на снимката' });
    expect(within(people).getByText('баба Гана')).toBeTruthy();
    expect(kept().mentions).toEqual([
      {
        ...{ role: 'shown', name: 'баба Гана', declared: 'deceased' },
        ...{ bornIn: null, diedIn: 1951, position: null },
      },
    ]);
    await next('За кого изпращаш снимката?');
    await choose('За мен или за моето семейство');
    await next('Чия е снимката?');
    expect(kept().giver).toBeNull();

    await choose('У мен');
    await choose(/Аз или човек от семейството ми/u);
    await next('Може ли да се познае жив човек?');
    expect(kept()).toMatchObject({ holder: 'contributor', rights: 'own_work' });

    await choose('Не');
    await next('Готово ли е?');
    expect(kept()).toMatchObject({ showsLiving: false, title: 'Жътва край реката' });
    expect(screen.getByText('около 1935 г.')).toBeTruthy();
  });

  it('ask which war was meant, and by which calendar a day was written', async () => {
    await open(DRAFT, 'Какво се вижда?');
    fill(/Кратко заглавие/u, 'Войници');
    await next('Кога е било?');

    fill(/с твои думи/u, 'преди войната');
    await choose('не по-късно от 1912 г.');
    await next('Къде е било?');
    expect(kept().date).toEqual({ edtf: '../1912', calendar: null });

    press('Назад');
    fill(/с твои думи/u, '12 юни 1903');
    await choose('По стария');
    await next('Къде е било?');
    expect(kept().date).toEqual({ edtf: '1903-06-12', calendar: 'julian' });

    press('Назад');
    fill(/с твои думи/u, '12 юни 1935');
    expect(screen.queryByLabelText('По стария')).toBeNull();
    await next('Къде е било?');
    expect(kept().date).toEqual({ edtf: '1935-06-12', calendar: 'gregorian' });

    press('Назад');
    fill(/с твои думи/u, 'когато баба беше малка');
    expect(screen.getByText(/Не разбираме коя година/u)).toBeTruthy();
    await next('Къде е било?');
    expect(kept()).toMatchObject({ dated: 'когато баба беше малка', date: null });
  });

  it('let somebody be found in the picture, with a finger or with the keys', async () => {
    await open(WHOLE, 'Готово ли е?');
    press('Промени: Кой е на снимката?');
    const picture = screen.getByRole('img');
    const frame = picture.closest('div') ?? picture;
    frame.getBoundingClientRect = () => new DOMRect(10, 20, 200, 100);
    const markAt = () => {
      const mark = frame.querySelector('circle');
      return mark && [mark.getAttribute('cx'), mark.getAttribute('cy')];
    };

    fireEvent.click(picture, { clientX: 60, clientY: 70 });
    expect(markAt()).toBeNull();

    press('Покажи баба Гана на снимката');
    expect(document.activeElement?.textContent).toBe('Докосни баба Гана на снимката.');
    expect(screen.getByRole('img')).toBe(picture);
    fireEvent.click(picture, { clientX: 60, clientY: 70 });
    expect(markAt()).toEqual(['25%', '50%']);
    fireEvent.change(screen.getByLabelText('Наляво или надясно'), {
      target: { value: '300' },
    });
    fireEvent.change(screen.getByLabelText('Нагоре или надолу'), { target: { value: '410' } });
    expect(markAt()).toEqual(['30%', '41%']);
    expect(screen.getByText('1. баба Гана')).toBeTruthy();
    fireEvent.click(picture, { clientX: 500, clientY: 0 });
    expect(markAt()).toEqual(['100%', '0%']);

    press('Готово');
    expect(document.activeElement?.textContent).toBe('Покажи баба Гана на снимката');
    fireEvent.click(picture, { clientX: 60, clientY: 70 });
    expect(markAt()).toEqual(['100%', '0%']);
    await next('За кого изпращаш снимката?');
    expect(kept().mentions).toMatchObject([{ name: 'баба Гана', position: { x: 1000, y: 0 } }]);

    press('Назад');
    press('Покажи баба Гана на снимката');
    press('Махни знака');
    expect(markAt()).toBeNull();
    press('Махни баба Гана');
    expect(screen.queryByLabelText('Наляво или надясно')).toBeNull();
  });

  it('take a place from the list, and let go of it again', async () => {
    await open({ ...WHOLE, facts: { ...TOLD, title: null } }, 'Какво се вижда?');
    fill(/Кратко заглавие/u, 'Сватба');
    await next('Кога е било?');
    await next('Къде е било?');
    expect(screen.getByText('Трявна', { selector: 'b' })).toBeTruthy();
    press('Махни Трявна');
    expect(screen.getByText(/Още не е избрано място/u)).toBeTruthy();
    await next('Кой е на снимката?');
    expect(kept().settlements).toEqual([]);
    expect(kept().mentions[0]).toMatchObject({ id: ID, name: 'баба Гана', bornIn: null });
    press('Махни баба Гана');
    await next('За кого изпращаш снимката?');
    expect(kept().mentions).toEqual([]);
  });

  it('say beside the field what is wrong with an answer, and stay there', async () => {
    await open(DRAFT, 'Какво се вижда?');
    fill(/Кратко заглавие/u, 'Сватбата на 7523169263');
    answer(400, { error: { code: 'bad_request', fields: ['body.title'] } });
    press('Напред');
    expect(await screen.findByText('Напиши поне 3 знака, без ЕГН.')).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(/Кратко заглавие/u));

    fill(/Кратко заглавие/u, 'Сватба');
    answer(503, {});
    press('Напред');
    expect(await screen.findByText(/Не успяхме да запазим отговора/u)).toBeTruthy();
    answer(409, {});
    press('Напред');
    expect(await screen.findByText(/вече е изпратен/u)).toBeTruthy();
  });

  it('check the years of a person before they are sent, and hear what the server says', async () => {
    await open({ ...WHOLE, mentions: [] }, 'Готово ли е?');
    press('Промени: Кой е на снимката?');
    fill(/Родена или роден/u, '1903');
    press('Напред');
    expect(await screen.findByText('Напиши името, без ЕГН.')).toBeTruthy();
    fill(/Как се казва/u, 'баба Гана');
    fill(/Родена или роден/u, 'сто');
    fill(/Починала или починал/u, 'две');
    press('Напред');
    expect(await screen.findByText('Напиши година като 1903.')).toBeTruthy();
    fill(/Родена или роден/u, '1951');
    fill(/Починала или починал/u, '1903');
    answer(400, { error: { code: 'bad_request', fields: ['body.mentions.0.diedIn'] } });
    press('Напред');
    expect(await screen.findByText(/Напиши година след раждането/u)).toBeTruthy();
  });

  it('ask for a name where somebody else has a say', async () => {
    await open(WHOLE, 'Готово ли е?');
    press('Промени: Чия е снимката?');
    expect(screen.queryByLabelText(/Коя е институцията/u)).toBeNull();
    await choose('В музей, читалище или друга институция');
    await choose('Друг човек, който е разрешил да я покажем');
    fill(/Коя е институцията/u, 'Музеят в Трявна');
    fill(/за разрешението/u, 'Донка Примерова, 2026');
    await next('Може ли да се познае жив човек?');
    expect(kept()).toMatchObject({
      ...{ holder: 'institution', institution: 'Музеят в Трявна' },
      ...{ rights: 'permission', rightsNote: 'Донка Примерова, 2026' },
    });
  });
});

describe('an item with all answers', () => {
  it('is handed over, and can be taken back', async () => {
    await open(WHOLE, 'Готово ли е?');
    answer(202, {});
    answer(200, { ...WHOLE, state: 'uploaded' });
    press('Изпрати в архива');
    expect(await screen.findByRole('heading', { name: 'Записът е при нас' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'списъка с твоите записи' }).getAttribute('href')).toBe(
      '/prinos',
    );
    answer(200, {});
    answer(200, WHOLE);
    press('Върни го, за да го промениш');
    expect(await screen.findByRole('heading', { name: 'Готово ли е?' })).toBeTruthy();
  });

  it('says which names wait for the word of one of us', async () => {
    const [known] = WHOLE.mentions;
    if (!known) throw new Error('Somebody is named in it');
    await open(WHOLE, 'Готово ли е?');
    answer(202, {});
    answer(200, {
      ...{ ...WHOLE, state: 'uploaded' },
      mentions: [known, { ...known, id: 'another', name: 'дядо Вълчо', isDoubtful: true }],
    });
    press('Изпрати в архива');
    const names = (await screen.findByText(/^Тези имена още не се виждат/u)).nextElementSibling;
    expect(names?.textContent).toBe('дядо Вълчо');
  });

  it('shows what is still missing, and why a file was refused', async () => {
    const refused = { ...DRAFT.files[0], state: 'refused', fault: 'broken', views: [], hidden: [] };
    await open(
      { ...WHOLE, facts: { ...TOLD, rights: null, showsLiving: null }, files: [refused] },
      'Готово ли е?',
    );
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('Не можем да я приемем: повредена е')).toBeTruthy();
    answer(400, { error: { code: 'bad_request', fields: ['body.rights', 'body.showsLiving'] } });
    press('Изпрати в архива');
    expect(await screen.findByText(/Липсва още нещо/u)).toBeTruthy();
    expect(screen.getAllByRole('alert')).toHaveLength(3);

    answer(200, {});
    answer(200, { ...WHOLE, files: [] });
    press('Махни я');
    await vi.waitFor(() => {
      expect(screen.queryByText(/повредена е/u)).toBeNull();
    });
  });

  it('says so if it could not be sent', async () => {
    await open(WHOLE, 'Готово ли е?');
    answer(503, {});
    press('Изпрати в архива');
    expect(await screen.findByText(/Не успяхме да го изпратим/u)).toBeTruthy();
  });

  it('is deleted after one more question', async () => {
    await open(WHOLE, 'Готово ли е?');
    press('Изтрий го завинаги');
    expect(screen.getByText(/изчезват завинаги/u)).toBeTruthy();
    answer(200, {});
    press('Изтрий го завинаги');
    expect(await screen.findByText('Записът е изтрит.')).toBeTruthy();
  });
});

it('leads to the list if the address names no item', () => {
  show(<Page />);
  expect(screen.getByText(/Избери записа си от/u)).toBeTruthy();
});
