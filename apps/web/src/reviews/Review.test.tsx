// @vitest-environment jsdom
import { takeDownItem } from '@rodnapamet/contracts';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addresses,
  alert,
  answer,
  dialog,
  fill,
  press,
  startAfresh,
  unfold,
} from '../../tests/answers.ts';
import { playsAt } from '../../tests/recordings.tsx';
import {
  BOOK,
  FILE,
  ID,
  LIST,
  MEMBER,
  OTHER_ID,
  PHOTO,
  SECOND_FILE,
  TALK,
} from '../../tests/reviewed.ts';
import { openReview } from '../../tests/reviewing.tsx';

beforeAll(teachDialogs);
beforeEach(() => {
  vi.useFakeTimers({ now: new Date('2026-12-22T09:00:00+02:00'), toFake: ['Date'] });
  startAfresh();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const view = (file: string, name: string) => `${LIST}/${ID}/files/${file}/views/${name}`;
const textOf = (file: string, page: number) => `${LIST}/${ID}/files/${file}/pages/${String(page)}`;
/** What stands beside a name in what was told. */
const fact = (name: string) =>
  screen.getByText(name, { selector: 'dt' }).nextElementSibling?.textContent;
const tick = (name: string) => {
  fireEvent.click(screen.getByRole('checkbox', { name }));
};
const tickAll = (question: string) => {
  const boxes = within(screen.getByRole('group', { name: question })).getAllByRole('checkbox');
  for (const box of boxes) fireEvent.click(box);
  return boxes.length;
};
const CHECKS = 'Отбележи това, което наистина е направено:';
const NOTHING_WAITS = { items: [], next: null };

describe('a photograph before everybody sees it', () => {
  it('shows all that was told about it', async () => {
    await openReview(PHOTO);
    expect(fact('Вид')).toBe('Снимка');
    expect(fact('Кога')).toBe('12 юли 1903 г. по стария календар');
    expect(fact('Кога, с думите на човека')).toBe('лятото на 1903 г.');
    expect(fact('Къде')).toBe('Белица (Трявна)');
    expect(fact('Кой го е направил')).toBe('Не се знае');
    expect(fact('Къде е оригиналът')).toBe('У човека, който го е качил');
    expect(fact('Вижда ли се човек, който може да е жив?')).toBe('Да');
    expect(screen.queryByText('Източник')).toBeNull();
    expect(screen.getByText('Вторият ред.')).toBeTruthy();
    expect(screen.getByText('Донка Примерова').parentElement?.textContent).toBe(
      'Донка Примерова: вижда се, вече не е жив, по думите на този, който го е качил, ' +
        'род. 1880 г., поч. 1951 г.',
    );
    expect(screen.getByText(/^на глас, 13 декември 2026/u).textContent).toMatch(/вече не важи/u);
    expect(screen.queryByText(/Качено от/u)).toBeNull();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('says for whom it was brought, by whom, and why it came back before', async () => {
    await openReview({
      ...{ ...PHOTO, member: MEMBER, given: { isAgreed: false }, consents: [], mentions: [] },
      facts: { ...PHOTO.facts, date: { edtf: '1903', calendar: null } },
      decisions: [
        {
          ...{ decidedAt: '2026-12-10T08:00:00.000Z', outcome: 'sent_back' },
          ...{ reasons: ['facts_unclear'], words: 'Кой е човекът вдясно?' },
        },
        {
          ...{ decidedAt: '2026-12-02T08:00:00.000Z', outcome: 'published' },
          ...{ reasons: [], words: null },
        },
      ],
    });
    expect(fact('За кого е качено')).toBe('Качено е за друг човек. Съгласието му вече не важи.');
    expect(fact('Кога')).toBe('1903 г.');
    expect(screen.getByText('Няма съгласие.')).toBeTruthy();
    expect(screen.getByText('Никой не е назован.')).toBeTruthy();
    expect(
      screen
        .getByRole('link', { name: 'Виж профила на човека, който го е качил' })
        .getAttribute('href'),
    ).toBe(`/ekip#${MEMBER}`);
    expect(screen.getByText('Кой е човекът вдясно?', { exact: false })).toBeTruthy();
    expect(screen.getByText(/2 декември 2026/u)).toBeTruthy();
  });

  it('shows each picture as everybody will see it, also close', async () => {
    await openReview(PHOTO);
    const small = document.querySelector(`img[src="${view(FILE, 'medium')}"]`);
    if (!small) throw new Error('There is no picture.');
    Object.defineProperty(small, 'naturalWidth', { value: 300 });
    Object.defineProperty(small, 'naturalHeight', { value: 0, configurable: true });
    fireEvent.load(small);
    Object.defineProperty(small, 'naturalHeight', { value: 200 });
    fireEvent.load(small);
    press('Разгледай: Снимка 2 от 2');
    expect(dialog().getAllByText('Снимка 2 от 2')).toBeTruthy();
    press('Отблизо', dialog());
    await waitFor(() => {
      expect(
        document.querySelector(`dialog img[src="${view(SECOND_FILE, 'large')}"]`),
      ).toBeTruthy();
    });
  });
});

describe('a book before everybody sees it', () => {
  const PAGE_2 = { text: 'ЕГН 7501020018\n\nПети ред', isChecked: false };

  it('leads to the page on which a program has found a personal number', async () => {
    await openReview(BOOK);
    expect(fact('Бележка за правата, само за нас')).toBe('Писмо от наследниците.');
    expect(fact('Оригинал')).toBe('Читалище');
    expect(screen.queryByText('Съгласия на хората, които се виждат')).toBeNull();
    // Only the first page of each file stands here.
    expect(
      screen.getAllByRole('button', { name: /^Разгледай/u }).map(({ textContent }) => textContent),
    ).toHaveLength(2);
    answer(200, PAGE_2);
    press('Покажи мястото: Страница 2 от 3');
    expect(document.querySelector(`dialog img[src="${view(FILE, 'medium')}?page=2"]`)).toBeTruthy();
    press('Текст', dialog());
    expect(await dialog().findByText('Пети ред')).toBeTruthy();
    expect(dialog().getByText('Още никой не го е проверил. Може да има грешки.')).toBeTruthy();
    expect(addresses().at(-1)).toBe(textOf(FILE, 2));
  });

  it('asks again for a text that has not come, and says when there is none', async () => {
    await openReview(BOOK);
    press('Разгледай: Страница 3 от 3');
    answer(500);
    press('Текст', dialog());
    expect(await dialog().findByText('Текстът не дойде.')).toBeTruthy();
    answer(200, { text: null, isChecked: false });
    press('Опитай пак', dialog());
    expect(await dialog().findByText('Тук няма текст.')).toBeTruthy();
    expect(addresses().at(-1)).toBe(textOf(SECOND_FILE, 1));
  });
});

describe('a recording before everybody hears it', () => {
  const FIRST = { text: 'Родена съм в Белица.\nИмахме две крави.', isChecked: true };
  const playing = () => document.querySelector('audio')?.src.replace(location.origin, '');

  it('is heard whole, by its questions', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    await openReview(TALK, FIRST);
    expect(fact('Вид на записа')).toBe('Отговори на въпросите на РоднаПамет');
    expect(fact('Език')).toBe('български');
    expect(playing()).toBe(view(FILE, 'whole'));
    playsAt(25);
    const chapters = within(screen.getByRole('list', { name: 'Какво има в записа' }));
    const [first, second] = chapters.getAllByRole('button');
    expect(first?.getAttribute('aria-current')).toBe('true');
    expect(first?.textContent).toMatch(/Тайната на здравото семейство е….*Част 1, 0:20/u);
    if (second) fireEvent.click(second);
    expect(playing()).toBe(view(SECOND_FILE, 'whole'));
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('lets one of us hear how each speaker agrees', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    await openReview(TALK, FIRST);
    expect(screen.getByText('баба Донка').parentElement?.textContent).toMatch(
      /^баба Донказа човека, който го е качил: баба или дядо, на 84 години в записа, от Белица \(Трявна\), жив човекна глас, 1 декември 2026 г.: важиИмето не бива да се вижда\.$/u,
    );
    expect(screen.getByText('Без име').parentElement?.textContent).toBe(
      'Без имечовекът, който го е качилОще няма съгласие.',
    );
    press('Чуй съгласието: баба Донка');
    expect(playing()).toBe(view(SECOND_FILE, 'whole'));
  });

  it('plays what others will not hear, and the recording as they will hear it', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    await openReview(TALK, FIRST);
    press('Чуй Част 2, 0:03–0:05');
    expect(playing()).toBe(view(SECOND_FILE, 'whole'));
    const [, others] = document.querySelectorAll('audio');
    expect(others?.src).toBe(location.origin + view(FILE, 'sound'));
  });

  it('shows what is said, ten minutes at a time', async () => {
    await openReview(TALK, FIRST);
    expect(await screen.findByText('Имахме две крави.')).toBeTruthy();
    expect(screen.getByText('Човек е проверил текста.')).toBeTruthy();
    expect(screen.getByText('Част 1, от 0:00 до 10:00')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Предишните 10 минути' })).toBeNull();
    answer(200, { text: 'Второто.', isChecked: true });
    press('Покажи мястото: Част 1, от 10:00 до 11:40');
    expect(await screen.findByText('Второто.')).toBeTruthy();
    expect(addresses().at(-1)).toBe(textOf(FILE, 2));
    answer(200, { text: '', isChecked: true });
    press('Следващите 10 минути');
    expect(await screen.findByText('Част 2, от 0:00 до 0:30')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Следващите 10 минути' })).toBeNull();
    answer(200, { text: 'Пак второто.', isChecked: true });
    press('Предишните 10 минути');
    expect(await screen.findByText('Пак второто.')).toBeTruthy();
  });

  it('has neither questions nor silent places when nobody has told of them', async () => {
    const [file] = TALK.files;
    if (!file) throw new Error('There is no file.');
    await openReview(
      { ...TALK, interview: null, numbers: [], files: [{ ...file, seconds: 90, muted: [] }] },
      FIRST,
    );
    expect(await screen.findByText('Част 1, от 0:00 до 1:30')).toBeTruthy();
    expect(screen.queryByText('Хора, които говорят')).toBeNull();
    expect(screen.queryByText('Какво има в записа')).toBeNull();
    expect(screen.queryByText('Така ще се чува на сайта')).toBeNull();
  });
});

describe('what becomes of it', () => {
  it('is published only after everything was looked at', async () => {
    await openReview(PHOTO);
    tick('Прочетено е всичко, което е разказано.');
    press('Публикувай');
    expect(await alert()).toBe('Отбележи всичко, или го върни.');
    tick('Прочетено е всичко, което е разказано.');
    expect(tickAll(CHECKS)).toBe(4);
    answer(200);
    answer(200, NOTHING_WAITS);
    press('Публикувай');
    expect(await screen.findByText('Публикувано е.')).toBeTruthy();
    expect(await screen.findByText('Нищо не чака преглед.')).toBeTruthy();
    expect(JSON.parse(String(sent()))).toEqual({ decision: 'publish', checked: PHOTO.checks });
  });

  it('says what stands in the way', async () => {
    await openReview(PHOTO);
    tickAll(CHECKS);
    answer(409);
    press('Публикувай');
    expect(await alert()).toMatch(/^Не може да се публикува сега\./u);
  });

  it('is not published before the speakers have had their days', async () => {
    await openReview({ ...PHOTO, notBefore: '2026-12-27T08:10:00.000Z' });
    expect(screen.getByText(/след последното съгласие: 27 декември 2026/u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Публикувай' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Върни го' })).toBeTruthy();
  });

  it('is published once these days are over', async () => {
    await openReview({ ...PHOTO, notBefore: '2026-12-20T08:10:00.000Z' });
    expect(screen.getByRole('button', { name: 'Публикувай' })).toBeTruthy();
  });

  it('goes back with reasons, and in words where there is no reason for it', async () => {
    await openReview(PHOTO);
    press('Върни го');
    expect(await alert()).toBe('Избери поне една причина.');
    tick('Друго');
    press('Върни го');
    const wrong = await screen.findByText(/^Напиши поне 10 и най-много 1000 знака\./u);
    const words = screen.getByLabelText('Какво да направи');
    expect(words.getAttribute('aria-invalid')).toBe('true');
    expect(words.getAttribute('aria-describedby')).toContain(wrong.id);
    fill('Какво да направи', ' Кой е? ');
    press('Върни го');
    expect(answersCount()).toBe(4);
    fill('Какво да направи', ' Кой е човекът вдясно? ');
    answer(200);
    answer(200, NOTHING_WAITS);
    press('Върни го');
    expect(await screen.findByText('Върнато е.')).toBeTruthy();
    expect(JSON.parse(String(sent()))).toEqual({
      ...{ decision: 'send_back', reasons: ['other'], words: 'Кой е човекът вдясно?' },
    });
  });

  it('goes back without words when the reason says enough', async () => {
    await openReview(PHOTO);
    tick('Вижда се ЕГН. Закрий го.');
    answer(200);
    press('Върни го');
    await waitFor(() => {
      expect(addresses()).toContain(`${LIST}/${ID}/decision`);
    });
    expect(JSON.parse(String(sent()))).toEqual({
      ...{ decision: 'send_back', reasons: ['personal_number'], words: null },
    });
  });

  it('goes back to nobody when its contributor has left us', async () => {
    await openReview({ ...PHOTO, hasLeft: true });
    expect(
      screen.getByText(/^Човекът, който го е качил, вече няма профил при нас\./u),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Върни го' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Публикувай' })).toBeTruthy();
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });
});

const HIDDEN = '2026-12-20T10:00:00.000Z';
const TAKEN_DOWN = {
  ...{ takenDownAt: HIDDEN, ground: 'law' as const, cause: 'report' as const, isYours: false },
  explanation: 'Вижда се детето на съседите.\n\nТе не са съгласни.',
};
const AGREED = 'Прочетени са причините, разгледано е всичко и причините са верни.';

describe('something that nobody can see any more', () => {
  const taken = { ...PHOTO, hiddenAt: HIDDEN, takedown: TAKEN_DOWN };

  it('shows the reasons, and goes for good once a second person agrees', async () => {
    await openReview(taken);
    expect(screen.getByText(/^Не се вижда от 20 декември 2026/u)).toBeTruthy();
    expect(screen.getByText('Свалено е от друг от екипа.')).toBeTruthy();
    expect(screen.getByText('Основание: нарушение на закона')).toBeTruthy();
    expect(screen.getByText('Как разбрахме: от сигнал')).toBeTruthy();
    expect(screen.getByText('Вижда се детето на съседите.')).toBeTruthy();
    expect(screen.getByText('Те не са съгласни.')).toBeTruthy();
    expect(screen.getByText(/ще получи причините, които стоят по-горе\.$/u)).toBeTruthy();
    expect(await accessibilityProblems(document.body)).toEqual([]);

    press('Махни го завинаги');
    expect(await alert()).toMatch(/^Отбележи го, ако е така\./u);
    tick(AGREED);
    answer(200);
    answer(200, NOTHING_WAITS);
    press('Махни го завинаги');
    expect(await screen.findByText('Махнато е завинаги.')).toBeTruthy();
    expect(JSON.parse(String(sent()))).toEqual({ decision: 'remove' });
  });

  it('promises the reasons to nobody when its contributor has left us', async () => {
    await openReview({ ...taken, hasLeft: true });
    expect(screen.getByText(/^Изтриват се и файловете/u)).toBeTruthy();
    expect(screen.queryByText(/ще получи причините/u)).toBeNull();
  });

  it('can still go back or come out again', async () => {
    await openReview(taken);
    expect(screen.getByRole('button', { name: 'Публикувай' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Върни го' })).toBeTruthy();
  });

  it('says so when it cannot go now', async () => {
    await openReview(taken);
    tick(AGREED);
    answer(409);
    press('Махни го завинаги');
    expect(await alert()).toMatch(/^Не може да се махне сега\./u);
  });

  it('is not removed by whoever has taken it down', async () => {
    await openReview({ ...taken, takedown: { ...TAKEN_DOWN, isYours: true } });
    expect(screen.getByText('Свалено е от теб.')).toBeTruthy();
    expect(screen.getByText(/друг от екипа решава дали да се махне/u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Махни го завинаги' })).toBeNull();
  });

  it('may have gone because somebody does not agree any more', async () => {
    await openReview({ ...PHOTO, hiddenAt: HIDDEN });
    expect(screen.getByText(/^Никой от нас не го е свалил\./u)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Махни го завинаги' })).toBeNull();
  });

  it('gets its reasons here, and then somebody else decides', async () => {
    await openReview(PHOTO);
    expect(screen.queryByText('Защо не се вижда')).toBeNull();
    expect(screen.getByText(/^Първо някой трябва да напише причините/u)).toBeTruthy();
    unfold('Напиши причините');
    expect(screen.queryByLabelText('Адрес на страницата')).toBeNull();
    fill('Какво не е наред', 'Вижда се детето на съседите.');
    answer(200);
    answer(200, NOTHING_WAITS);
    press('Изпрати причините');
    expect(await screen.findByText(/^Причините са изпратени\./u)).toBeTruthy();
    const wish = calls().find(([to]) => to === takeDownItem.path)?.[1]?.body;
    expect(JSON.parse(wish as string)).toEqual({
      ...{ item: ID, ground: 'law', cause: 'report', explanation: 'Вижда се детето на съседите.' },
    });
  });
});

const calls = () => vi.mocked(fetch).mock.calls;
const answersCount = () => calls().length;
/** What was sent with the decision. */
const sent = () =>
  calls().find(([to]) => to === `${LIST}/${ID}/decision`)?.[1]?.body as string | undefined;

describe('somebody who is said to have died', () => {
  const donka = { id: OTHER_ID, role: 'shown', name: 'баба Донка', declared: 'deceased' } as const;
  const doubtful = { ...PHOTO, mentions: [{ ...donka, isDoubtful: true }] };

  it('is confirmed beside what was told, and the review is read anew', async () => {
    await openReview(doubtful);
    unfold('баба Донка: потвърди смъртта');
    fill('Откъде го знаеш', 'known');
    answer(200, {});
    answer(200, { ...PHOTO, mentions: [donka] });
    press('Потвърди');
    expect(await screen.findByText('Потвърдено е. Името вече се вижда.')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByText('баба Донка: потвърди смъртта')).toBeNull();
    });
    expect(addresses().slice(-2)).toEqual([
      `/api/v1/staff/deaths/${OTHER_ID}/confirmation`,
      `${LIST}/${ID}`,
    ]);
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('needs nobody when somebody has confirmed it', async () => {
    await openReview({ ...PHOTO, mentions: [donka] });
    expect(screen.queryByText('баба Донка: потвърди смъртта')).toBeNull();
  });
});
