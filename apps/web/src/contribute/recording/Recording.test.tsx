// @vitest-environment jsdom
import { accessibilityProblems } from '@rodnapamet/ui/testing';
import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Page from '../../../app/[locale]/prinos/interviu/page.tsx';
import { alert, answer, asked, fill, press, startAfresh } from '../../../tests/answers.ts';
import {
  ANA,
  donka,
  moveTo,
  named,
  nextToEnd,
  openRecording,
  playsAt,
  RECORDED,
  SECOND_FILE,
  TALK,
  told,
} from '../../../tests/recordings.tsx';
import { show } from '../../../tests/show.tsx';
import { choose, DRAFT, EMPTY, FILE, ID, kept, next } from '../../../tests/telling.tsx';

const WHAT = 'Как да се казва записът?';
const FORM = 'Какъв е разговорът?';
const CHAPTERS = 'За какво се говори?';
const WHEN = 'Кога е записан?';
const END = 'Готово ли е?';
const ADD = (place: string) => `Отбележи тема на ${place}`;
const GIVEN = { way: 'spoken', givenAt: '2026-12-20T10:00:00.000Z', isNamed: false } as const;

beforeEach(startAfresh);

describe('the page for a talk', () => {
  it('tells how to record one as long as the address names none', async () => {
    const { container } = show(<Page />);
    expect(screen.getByRole('heading', { name: 'Започнете със съгласието' })).toBeTruthy();
    expect(screen.getByText('Тайната на дългия живот е…').closest('ol')?.children).toHaveLength(13);
    expect(container.querySelectorAll('blockquote')).toHaveLength(2);
    expect(await accessibilityProblems(container)).toEqual([]);
  });

  it('reads the same in English', () => {
    show(<Page />, 'en');
    expect(screen.getByRole('heading', { name: 'Begin with their consent' })).toBeTruthy();
  });

  it('leads to the list if the address names something else than a recording', async () => {
    location.hash = `#${ID}`;
    answer(200, DRAFT);
    show(<Page />);
    const list = await screen.findByRole('link', { name: 'списъка' });
    expect(list.getAttribute('href')).toBe('/prinos');
  });

  it('says so if it could not be opened', async () => {
    location.hash = `#${ID}`;
    answer(404);
    show(<Page />);
    expect(await alert()).toMatch(/Не успяхме да отворим записа/u);
  });
});

describe('the questions about a talk', () => {
  it('begin with what it is', async () => {
    await openRecording(RECORDED, WHAT);
    expect(screen.getByRole('group', { name: 'Запис на разговор' })).toBeTruthy();
    fill(/Кратко заглавие/u, 'Седенките в Трявна');
    await next(FORM);
    expect(kept()).toMatchObject({ kind: 'audio', title: 'Седенките в Трявна' });
    expect(screen.getByRole('group', { name: 'Седенките в Трявна' })).toBeTruthy();

    press('Напред');
    expect(await alert()).toBe('Избери какъв е разговорът.');
    await choose(/^Приказка, песен или разказ/u);
    press('Напред');
    expect(await screen.findByText('Избери какво чуваме.')).toBeTruthy();
    await choose('Легенда');
    await next(CHAPTERS);
    expect(told()).toEqual({
      ...{ form: 'story', story: 'legend', chapters: [], speakers: [], muted: [] },
    });
    press('Назад');
    await choose(/^Друг разговор/u);
    expect(screen.queryByText('Какво чуваме?')).toBeNull();
    await next(CHAPTERS);
    expect(told()).toMatchObject({ form: 'talk', story: null });
  });

  it('let somebody mark where each of our questions is answered', async () => {
    await openRecording(named(TALK), END);
    press(`Промени: ${CHAPTERS}`);
    expect(screen.getByText('Още няма отбелязана тема.')).toBeTruthy();
    const question = screen.getByLabelText<HTMLSelectElement>('Кой въпрос започва тук?');
    expect(question.value).toBe('1');

    playsAt(65.7);
    answer(200);
    press(ADD('Част 1, 1:05'));
    const list = await screen.findByRole('list', { name: 'Отбелязани теми' });
    expect(within(list).getByText('Част 1, 1:05')).toBeTruthy();
    expect(told().chapters).toEqual([{ file: FILE, second: 65, question: 1, title: null }]);
    expect(
      screen.getByLabelText<HTMLSelectElement>('Кой въпрос започва тук?').value,
      'the next question',
    ).toBe('2');

    press('Част 2');
    moveTo(7);
    fill('Кой въпрос започва тук?', '');
    press(ADD('Част 2, 0:07'));
    expect(await screen.findByText('Напиши името на темата, без ЕГН.')).toBeTruthy();
    fill(/Как се казва темата/u, 'Седенките');
    answer(200);
    press(ADD('Част 2, 0:07'));
    await within(list).findByText('Седенките');
    expect(told().chapters[1]).toEqual({
      ...{ file: SECOND_FILE, second: 7, question: null, title: 'Седенките' },
    });

    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    press('Чуй „Тайната на здравото семейство е…“');
    expect(play).toHaveBeenCalledOnce();
    expect(document.querySelector('audio')?.getAttribute('src')).toBe(
      `/api/v1/archive/files/${FILE}/views/sound`,
    );
    press('Махни „Седенките“');
    expect(within(list).queryByText('Седенките')).toBeNull();
    await next(WHEN);
    expect(told().chapters).toHaveLength(1);
  });

  it('keep a theme that was typed without the button beside it', async () => {
    await openRecording(named({ ...TALK, form: 'talk' }), END);
    press(`Промени: ${CHAPTERS}`);
    expect(screen.queryByLabelText('Кой въпрос започва тук?')).toBeNull();
    fill(/Как се казва темата/u, 'Сватбата');
    answer(400, { error: { code: 'bad_request', fields: ['body.chapters.0.second'] } });
    press('Напред');
    expect(await alert()).toMatch(/^Тук вече започва друга тема/u);
    await next(WHEN);
    expect(told().chapters).toEqual([{ file: FILE, second: 0, question: null, title: 'Сватбата' }]);
  });

  it('wait with the themes until there is something to play', async () => {
    const files = RECORDED.files.map((file) => ({ ...file, state: 'refused', views: [] }));
    await openRecording({ ...named(TALK), files }, END);
    expect(screen.getByText(/^Още проверяваме записа/u)).toBeTruthy();
    press(`Промени: ${CHAPTERS}`);
    expect(screen.getByText(/^Ще можеш да отбелязваш теми/u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Отбележи/u })).toBeNull();
    await next(WHEN);
  });

  it('have room for so many themes only', async () => {
    const chapters = Array.from({ length: 200 }, (_, second) => ({
      ...{ file: FILE, second, question: null, title: `Тема ${String(second)}` },
    }));
    await openRecording(named({ ...TALK, chapters }), END);
    press(`Промени: ${CHAPTERS}`);
    expect(screen.getByText('Повече теми не се побират.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Отбележи/u })).toBeNull();
  });

  it('go on to everything that we ask about a photograph too', async () => {
    await openRecording(named({ ...TALK, form: 'talk' }), END);
    press(`Промени: ${WHEN}`);
    fill(/Напиши го с твои думи/u, '1987');
    await next('За кое място се говори?');
    expect(kept().dated).toBe('1987');
    await next('Кой говори?');
    answer(200);
    answer(200, named({ ...TALK, form: 'talk' }));
    press('Напред');
    await screen.findByRole('heading', { name: 'Кой е съгласен?' });
    press('Напред');
    await screen.findByRole('heading', { name: 'За кого се говори?' });
    fill(/Как се казва/u, 'дядо Петко');
    answer(200);
    press('Добави човека');
    expect(await screen.findByText('дядо Петко')).toBeTruthy();
    expect(kept().mentions).toMatchObject([{ name: 'дядо Петко', role: 'named' }]);
    await next('Чий е записът?');
    await choose('У роднина или познат');
    await choose(/^Друг човек, който е разрешил/u);
    fill(/Как се казва и какво знаеш/u, 'Иван, записвал за читалището');
    await next('За кого изпращаш записа?');
    await choose('За друг човек, който ме помоли');
    await choose('Каза „да“ пред мен');
    answer(201, { code: '123456789012' });
    press('Запиши съгласието');
    await screen.findByRole('heading', { name: 'Дай тази бележка на човека' });
    press('Бележката е дадена');
    await next('Говори ли се за друг жив човек?');
    expect(kept().giver).toEqual(expect.any(String));
    await choose('Да, или може би');
    await next('Какво да не се чува?');
    expect(kept().showsLiving).toBe(true);
    await nextToEnd();
    expect(screen.getByText('дядо Петко')).toBeTruthy();
    press('Промени: Кога е записан?');
    press('Назад');
    expect(screen.getByRole('heading', { name: CHAPTERS })).toBeTruthy();
  });

  it('do not ask from whom the contributor has their own recording', async () => {
    await openRecording(
      { ...named(TALK), facts: { ...EMPTY, kind: 'audio', title: 'Седенки', rights: 'expired' } },
      END,
    );
    expect(screen.getByText('За кого изпращаш записа?')).toBeTruthy();
    press('Промени: Чий е записът?');
    await choose('У мен');
    await choose(/Аз или човек от семейството ми/u);
    await next('Говори ли се за друг жив човек?');
    expect(kept()).toMatchObject({ rights: 'own_work', giver: null });
    await choose('Не');
    await nextToEnd();
    expect(screen.queryByText('За кого изпращаш записа?')).toBeNull();
    press('Промени: Чий е записът?');
    await choose('Човек, починал преди повече от 70 години');
    fill(/Как се казва и какво знаеш/u, 'Дядо Петко, записвал за читалището');
    await next('За кого изпращаш записа?');
  });
});

describe('a recording with all answers', () => {
  const whole = named({
    ...TALK,
    chapters: [{ file: FILE, second: 5, question: 2, title: null }],
    speakers: [
      { who: donka, consent: { ...GIVEN, worth: 'stands', heard: null } },
      { who: { ...donka, id: ANA, name: 'дядо Петко' }, consent: null },
    ],
  });

  it('is shown once more before it is handed over', async () => {
    await openRecording(whole, END);
    expect(screen.getByText('Отговори на въпросите на РоднаПамет')).toBeTruthy();
    expect(screen.getByText('Отбелязани теми: 1')).toBeTruthy();
    expect(screen.getByText('баба Донка, дядо Петко')).toBeTruthy();
    expect(screen.getByText('Дадени съгласия: 1 от 2')).toBeTruthy();
    const files = screen.getByRole('heading', { name: 'Файлове' }).nextElementSibling;
    expect(files?.textContent).toBe('Част 1ПроверенЧаст 2Проверен');
    answer(202);
    const late = { who: { ...donka, isDoubtful: true }, consent: null };
    answer(200, { ...named({ ...TALK, speakers: [late] }), state: 'uploaded' });
    press('Изпрати в архива');
    expect(await screen.findByRole('heading', { name: 'Записът е при нас' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'списъка с твоите записи' })).toBeTruthy();
    const names = screen.getByText(/^Тези имена още не се виждат/u).nextElementSibling;
    expect(names?.textContent).toBe('баба Донка');
    press('Изтрий го завинаги');
    expect(screen.getByText(/^Записът и отговорите ти изчезват завинаги/u)).toBeTruthy();
    answer(200);
    press('Изтрий го завинаги');
    expect(await screen.findByText('Записът е изтрит.')).toBeTruthy();
    expect(asked()).toEqual([`DELETE /api/v1/archive/items/${ID}`]);
  });

  it('names the question from which an answer is missing', async () => {
    await openRecording(whole, END);
    answer(400, {
      error: {
        ...{ code: 'bad_request', fields: ['interview.speakers.1.consent', 'interview.story'] },
      },
    });
    press('Изпрати в архива');
    expect(
      await screen.findAllByText('Още не е отговорено', {
        selector: '[role=alert] *, [role=alert]',
      }),
    ).toHaveLength(2);
  });
});
