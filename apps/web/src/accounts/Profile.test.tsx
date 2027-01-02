// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react';
import { accessibilityProblems, teachDialogs } from '@rodnapamet/ui/testing';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ComponentProps } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import * as page from '../../app/[locale]/moyat-profil/page.tsx';
import { focusWhen } from '../../tests/answers.ts';
import { show } from '../../tests/show.tsx';
import { Profile } from './Profile.tsx';

const answers = vi.fn<typeof fetch>();

beforeAll(teachDialogs);
beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  vi.stubGlobal('fetch', answers);
});

const HERE = {
  id: '1',
  kind: 'web',
  device: 'Firefox, Windows',
  isCurrent: true,
  createdAt: '2026-03-01T10:00:00.000Z',
  lastUsedAt: '2026-05-24T10:00:00.000Z',
};
const NEW = {
  profile: null,
  sessions: [HERE],
  broughtOver: null,
  leavesAt: null,
  suspension: null,
  roles: [],
};
const ANA = { ...NEW, profile: { name: 'Ана', grownUpOn: null } };
const YOUNG = { ...NEW, profile: { name: 'Ана', grownUpOn: '2029-05-24' } };

const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));
/** Method, address and content of the latest request. */
const asked = () => {
  const [to, about] = answers.mock.lastCall ?? [];
  const content = about?.body && (JSON.parse(about.body as string) as object);
  return [`${about?.method ?? ''} ${to as string}`, ...(content ? [content] : [])];
};
/** Somebody whose profile we brought over from the old site. */
const OLD = { ...NEW, broughtOver: { name: 'Ана Стоянова' } };
const press = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const fill = (label: string, value: string) => {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
};
const alert = async () => (await screen.findByRole('alert')).textContent;

/** The page of somebody who has just signed up and tells us about themselves. */
async function tell(
  name = 'Ана',
  [day, month, year]: readonly [string, string, string] = ['4', '5', '1961'],
  own: typeof NEW | typeof OLD = NEW,
) {
  answer(200, own);
  show(<page.default />);
  await screen.findByRole('form', { name: 'За теб' });
  fill('Име', name);
  fill('Ден', day);
  fill('Месец', month);
  fill('Година', year);
}

describe('whoever is new', () => {
  it('is asked for a name and a birthday, and then greeted', async () => {
    await tell();
    expect(asked()).toEqual(['GET /api/v1/profile']);
    expect(await accessibilityProblems(document.body)).toEqual([]);

    answer(201, { outcome: 'filled_in', leavesAt: null });
    answer(200, ANA);
    const focused = focusWhen(() => screen.queryByText('Здравей, Ана!'));
    press('Запиши');
    expect(asked()).toEqual(['POST /api/v1/profile', { name: 'Ана', bornOn: '1961-05-04' }]);
    const greeting = await screen.findByText('Здравей, Ана!');
    expect(screen.queryByRole('form')).toBeNull();
    // Whoever hears the page goes on there, and not at its beginning.
    expect(await focused).toBe(greeting.closest('[tabindex]'));
  });

  it('can choose the month by its name', async () => {
    await tell();
    const months = within(screen.getByLabelText('Месец')).getAllByRole('option');
    expect(months).toHaveLength(13);
    expect([months[1]?.textContent, months[12]?.textContent]).toEqual(['януари', 'декември']);
  });

  it('sends the form only once', async () => {
    await tell();
    answers.mockReturnValue(new Promise(() => undefined));
    press('Запиши');
    fireEvent.submit(screen.getByRole('form'));
    expect(answers).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Записваме…' })).toBeTruthy();
  });

  it('under 14 has no profile any more, and learns why', async () => {
    await tell('Ана', ['4', '5', '2020']);
    expect(localStorage.length).toBe(1);
    answer(201, { outcome: 'too_young', leavesAt: null });
    press('Запиши');
    const why = await screen.findByText(/навършил 14 години, затова изтрихме твоя/u);
    expect(document.activeElement?.contains(why)).toBe(true);
    expect(why.textContent).toContain('dom@rodnapamet.bg');
    expect(screen.queryByRole('form')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('hears nothing about the old site', async () => {
    await tell();
    expect(screen.queryByText(/идва от стария/u)).toBeNull();
  });

  it.each([
    ['name', 'Име', 'Напиши само име, на един ред.'],
    ['bornOn', 'Ден', 'Провери деня, месеца и годината.'],
  ])('learns what is wrong with "%s", and starts again there', async (field, label, words) => {
    await tell();
    answer(400, { error: { fields: [`body.${field}`] } });
    press('Запиши');
    expect(await screen.findByText(words)).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByLabelText(label));
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('can not give us an ЕГН', async () => {
    await tell('Ана 7523169263');
    press('Запиши');
    expect(await screen.findByText('Махни ЕГН-то. Не искаме да го пазим.')).toBeTruthy();
    expect(answers).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['our server fails', 500, {}],
    ['something else is wrong', 400, { error: { fields: ['body.other'] } }],
  ])('keeps what stands in the form if %s', async (_, status, body) => {
    await tell();
    answer(status, body);
    press('Запиши');
    expect(await alert()).toBe('Не успяхме. Опитай пак.');
    expect(screen.getByLabelText<HTMLInputElement>('Име').value).toBe('Ана');
  });

  it('is led to the way in if somebody has signed them out', async () => {
    await tell();
    answer(401);
    press('Запиши');
    await screen.findByText('В този браузър профилът ти не е отворен.');
    expect(localStorage.length).toBe(0);
  });
});

it('leads whoever has a profile to what they gave to the archive', async () => {
  answer(200, ANA);
  show(<page.default />);
  const way = await screen.findByRole('link', { name: 'Моите записи' });
  expect(way.getAttribute('href')).toBe('/moyat-profil/zapisi');
});

describe('whoever comes from the old site', () => {
  it('reads what we keep before they go on, and finds their name there', async () => {
    answer(200, OLD);
    show(<page.default />);
    await screen.findByRole('form', { name: 'За теб' });
    expect(screen.getByText(/профилът ти идва от стария/u)).toBeTruthy();
    const what = screen.getByRole('link', { name: 'какво пазим за теб' });
    expect(what.getAttribute('href')).toBe('/lichni-danni/profil');
    expect(screen.getByLabelText<HTMLInputElement>('Име').value).toBe('Ана Стоянова');
    expect(await accessibilityProblems(document.body)).toEqual([]);
  });

  it('writes their name themselves if we do not know it', async () => {
    answer(200, { ...NEW, broughtOver: { name: null } });
    show(<page.default />);
    await screen.findByRole('form', { name: 'За теб' });
    expect(screen.getByText(/профилът ти идва от стария/u)).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('Име').value).toBe('');
  });

  it('under 14 has two weeks to say that the date was wrong, and stays signed in', async () => {
    await tell('Ана', ['4', '5', '2020'], OLD);
    answer(201, { outcome: 'too_young', leavesAt: '2027-01-05T09:00:00.000Z' });
    press('Запиши');
    const why = await screen.findByText(/навършил 14 години, затова до 14 дни/u);
    expect(document.activeElement?.contains(why)).toBe(true);
    expect(screen.queryByRole('form')).toBeNull();
    expect(localStorage.length).toBe(1);
  });
});

describe('whoever has told us', () => {
  const open = async (own: object = ANA) => {
    answer(200, own);
    show(<page.default />);
    await screen.findByText('Здравей, Ана!');
  };

  it('is greeted and can change the name', async () => {
    await open();
    expect(screen.queryByText(/непознати/u)).toBeNull();
    press('Смени името');
    const dialog = within(screen.getByRole('dialog', { name: 'Смени името' }));
    expect(dialog.getByLabelText<HTMLInputElement>('Име').value).toBe('Ана');
    expect(dialog.queryByText('Дата на раждане')).toBeNull();

    fill('Име', 'Ана Петрова $&');
    answer(200);
    press('Запиши');
    await screen.findByText('Здравей, Ана Петрова $&!');
    expect(asked()).toEqual(['PUT /api/v1/profile/name', { name: 'Ана Петрова $&' }]);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Готово. Името е сменено.')).toBeTruthy();
    expect(screen.getByText('Firefox, Windows')).toBeTruthy();
  });

  it('can leave the name as it is', async () => {
    await open();
    press('Смени името');
    press('Затвори');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(answers).toHaveBeenCalledTimes(1);
  });

  it('is reminded that the profile goes, and where it can be kept', async () => {
    answer(200, { ...ANA, leavesAt: '2026-06-07T22:30:00.000Z' });
    show(<page.default />);
    expect(await screen.findByText(/^На 8 юни 2026 г\. ще изтрием профила ти\./u)).toBeDefined();
    expect(screen.getByRole('link', { name: 'Данните ми' }).getAttribute('href')).toBe(
      '/moyat-profil/danni',
    );
  });

  describe('whose account is suspended', () => {
    const suspension = {
      since: '2026-05-20T22:30:00.000Z',
      until: '2026-06-20T22:30:00.000Z',
      ground: 'law',
      cause: 'report',
      explanation: 'Качи снимки от чужда книга.\n\nАвторът ѝ ни писа.',
    };
    const text = async () => {
      show(<page.default />);
      const alert = await screen.findByRole('alert');
      return [alert, ...screen.getAllByText(/книга|Авторът|реши/u)].map((part) => part.textContent);
    };

    it('reads until when, why, and what they can do about it', async () => {
      answer(200, { ...ANA, suspension });
      expect(await text()).toEqual([
        'До 21 юни 2026 г. профилът ти е спрян. Причината е нарушение на закона. ' +
          'Научихме за него от сигнал.',
        'Качи снимки от чужда книга.',
        'Авторът ѝ ни писа.',
        'На 21 май 2026 г. така реши човек от екипа ни. Ако смяташ, че грешим, пиши ни на ' +
          'dom@rodnapamet.bg до шест месеца. Можеш да се обърнеш и към съда.',
      ]);
      expect(screen.getByText('Здравей, Ана!')).toBeDefined();
    });

    it('reads so when no end is set', async () => {
      answer(200, { ...ANA, suspension: { ...suspension, until: null, cause: 'team' } });
      const [first] = await text();
      expect(first).toBe(
        'Профилът ти е спрян, докато не го отворим отново. Причината е нарушение на закона. ' +
          'Забелязахме го сами.',
      );
    });
  });

  it('learns what is closed before they are 18, and until when', async () => {
    await open(YOUNG);
    const words = screen.getByText(/непознати/u).textContent;
    expect(words).toMatch(/^До 24 май 2029/u);
    expect(words).toContain('dom@rodnapamet.bg');
  });
});

it('leads whoever is not signed in to the way in, and the menu forgets them', async () => {
  localStorage.setItem('signed-in', 'yes');
  answer(401);
  show(<page.default />, 'en');
  await screen.findByText('You are not signed in with this browser.');
  expect(screen.queryByText(/glad to have you/u)).toBeNull();
  const [link] = screen.getAllByRole('link', { name: 'Sign in' });
  expect(link?.getAttribute('href')).toBe('/en#Login');
  expect(localStorage.length).toBe(0);
});

it('tries again when it is asked to', async () => {
  answer(500);
  show(<page.default />);
  await screen.findByText('Не успяхме да отворим профила ти.');
  answer(200, ANA);
  press('Опитай пак');
  await screen.findByText('Здравей, Ана!');
});

it('forgets the answer if the page has gone', async () => {
  let arrive: (response: Response) => void = () => undefined;
  answers.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  const { unmount } = show(<page.default />);
  unmount();
  arrive(Response.json(ANA));
  await new Promise((resolve) => setTimeout(resolve));
  expect(localStorage.length).toBe(0);
});

it('only welcomes until the page can ask', () => {
  const nothing = {
    ...{ paths: {}, texts: {}, form: {}, birthday: {}, devices: {} },
    ...{ home: '/', language: 'bg', longest: 100 },
  } as ComponentProps<typeof Profile>;
  expect(renderToStaticMarkup(<Profile {...nothing}>Здравей!</Profile>)).toBe('Здравей!');
});
