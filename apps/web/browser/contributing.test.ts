import { expect, type Locator, type Page, type Request } from '@playwright/test';
import type { DraftWish, OwnItemPage } from '@rodnapamet/contracts';
import { area, open, PAGES, test } from './site.ts';
import { obstacles } from './tools.ts';

const ITEM = '018f0000-0000-7000-8000-000000000403';
const FILE = '018f0000-0000-7000-8000-000000000404';
const PLACE = { id: '1847', name: 'Жеравна', kind: 'village', municipality: 'Котел' } as const;
const PROFILE = {
  ...{ profile: { name: 'Рада', grownUpOn: null }, sessions: [], roles: [] },
  ...{ broughtOver: null, leavesAt: null, suspension: null },
};
const PHOTO: OwnItemPage['files'][number] = {
  ...{ id: FILE, type: 'image/jpeg', size: 10, hidden: [], views: ['small', 'medium', 'large'] },
  state: 'ready',
};

/** Takes the place of our server and its storage, and keeps what one member gives: a single photograph. */
async function archive(page: Page) {
  let isSignedIn = false;
  let hasArrived = false;
  const item: OwnItemPage = {
    ...{ state: 'draft', changedAt: '2026-12-22T07:00:00.000Z' },
    ...{
      places: [PLACE],
      mentions: [],
      files: [PHOTO],
      consents: [],
      giver: null,
      givers: [],
      interview: null,
    },
    facts: {
      ...{ kind: 'photo', title: null, description: null, dated: null, date: null },
      ...{ settlements: [PLACE.id], holder: null, institution: null, source: null, rights: null },
      ...{ rightsNote: null, language: null, showsLiving: null },
    },
  };
  const begun: unknown[] = [];
  /** At these addresses the connection is gone once more. */
  const breaks: string[] = [];

  const onItsWay = () => ({
    ...{ id: FILE, state: hasArrived ? 'arrived' : 'awaited', missing: hasArrived ? [] : [1] },
  });
  const answers: Readonly<Record<string, (request: Request) => object>> = {
    'POST /sessions': () => {
      isSignedIn = true;
      return {};
    },
    'GET /profile': () => PROFILE,
    'GET /account/items': () => {
      const { state, changedAt, facts } = item;
      const line = { id: ITEM, kind: 'photo', title: facts.title, first: null, state, changedAt };
      return { items: begun.length ? [line] : [], next: null };
    },
    'POST /archive/items': (request) => {
      begun.push(request.postDataJSON());
      return { id: ITEM };
    },
    'POST /archive/items/item/files': onItsWay,
    'POST /archive/files/file/addresses': (request) => ({
      addresses: [{ number: 1, address: new URL('/api/v1/storage', request.url()).href }],
    }),
    'PUT /storage': () => {
      hasArrived = true;
      return {};
    },
    'POST /archive/files/file/arrival': onItsWay,
    'GET /account/items/item': () => item,
    'PUT /archive/items/item': (request) => {
      const { facts } = item;
      const told = request.postDataJSON() as DraftWish;
      for (const name of Object.keys(facts) as (keyof typeof facts)[]) {
        Object.assign(facts, { [name]: told[name] });
      }
      return {};
    },
    'POST /archive/items/item/sending': () => {
      Object.assign(item, { state: 'in_review' });
      return {};
    },
  };
  await page.route('/api/v1/**', async (route, request) => {
    const { pathname } = new URL(request.url());
    const what = `${request.method()} ${pathname.replace('/api/v1', '')}`
      .replace(ITEM, 'item')
      .replace(FILE, 'file');
    if (what.startsWith('GET /archive/files/file/views/')) {
      return route.fulfill({ contentType: 'image/svg+xml', body: area(600, 400, '#7a8a6a') });
    }
    const answer = answers[what];
    if (!answer) return route.fallback();
    const place = breaks.indexOf(what);
    if (place >= 0) {
      breaks.splice(place, 1);
      return route.abort();
    }
    if (!isSignedIn && what !== 'POST /sessions') return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ json: answer(request) });
  });
  return { item, begun, breaks };
}

/** How somebody gets on: with nothing but a keyboard, or with a finger. */
interface Hand {
  readonly goTo: (field: Locator) => Promise<void>;
  readonly press: (what: Locator) => Promise<void>;
  readonly choose: (radio: Locator) => Promise<void>;
}

/** More steps than any page of ours has from its beginning to its end. */
const MANY = 150;

function onKeyboard(page: Page): Hand {
  const isAt = (what: Locator) => what.evaluate((one) => one === document.activeElement);
  const reach = async (isThere: () => Promise<boolean>) => {
    for (let steps = 0; !(await isThere()); steps += 1) {
      expect(steps, 'steps with the tabulator').toBeLessThan(MANY);
      await page.keyboard.press('Tab');
    }
  };
  const goTo = async (what: Locator) => {
    // Fields wait until the page can send. Nobody steps through it again and again until then.
    await expect(what).toBeEnabled();
    await reach(() => isAt(what));
  };
  return {
    goTo,
    press: async (what) => {
      await goTo(what);
      await page.keyboard.press('Enter');
    },
    choose: async (radio) => {
      await expect(radio).toBeVisible();
      const name = await radio.getAttribute('name');
      await reach(() =>
        page.evaluate((name) => document.activeElement?.getAttribute('name') === name, name),
      );
      while (!(await isAt(radio))) await page.keyboard.press('ArrowDown');
      if (!(await radio.isChecked())) await page.keyboard.press('Space');
    },
  };
}

const onPhone: Hand = {
  goTo: (field) => field.tap(),
  press: (what) => what.tap(),
  choose: (radio) => radio.tap(),
};

test('whoever goes past the menu before the page works still brings things for that village', async ({
  page,
}) => {
  await archive(page);
  const { promise: isLate, resolve: letGo } = Promise.withResolvers<undefined>();
  await page.route('**/*.js', async (route) => {
    await isLate;
    await route.continue();
  });
  await page.goto(`${PAGES.contribute.bg}#${PLACE.id}`, { waitUntil: 'commit' });
  await page.getByRole('link', { name: 'Към съдържанието' }).press('Enter');
  await expect(page).toHaveURL(/#content$/u);
  letGo(undefined);
  await expect(page).toHaveURL(new RegExp(`#${PLACE.id}$`, 'u'));

  const main = page.getByRole('main');
  await main.getByRole('link', { name: 'Вход' }).click();
  const signIn = main.getByRole('form', { name: 'Вход' });
  await signIn.getByLabel('Имейл').fill('rada@example.com');
  await signIn.getByLabel('Тайна дума').fill('три жълти дюли на прозореца');
  await page.keyboard.press('Enter');
  await expect(main.getByText(`в архива на ${PLACE.name}`)).toBeVisible();
});

/** Step 5.4 of the roadmap: with a keyboard only, on a phone, and with a broken connection. */
test('somebody signs in, sends a photograph for a village and tells about it', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(60_000);
  const { goTo, press, choose } = isMobile ? onPhone : onKeyboard(page);
  const { item, begun, breaks } = await archive(page);
  const main = page.getByRole('main');
  const button = (name: string) => main.getByRole('button', { name });
  const write = async (label: string | RegExp, words: string, where = main) => {
    await goTo(where.getByLabel(label));
    await page.keyboard.type(words);
  };
  const question = async (name: string) => {
    await expect(main.getByRole('heading', { name })).toBeVisible();
    expect(await obstacles(page)).toEqual([]);
  };

  // From the page of the village, past the menu, to sign in and back.
  await open(page, `${PAGES.contribute.bg}#${PLACE.id}`);
  if (!isMobile) await press(page.getByRole('link', { name: 'Към съдържанието' }));
  await press(main.getByRole('link', { name: 'Вход' }));
  const signIn = main.getByRole('form', { name: 'Вход' });
  await write('Имейл', 'rada@example.com', signIn);
  await write('Тайна дума', 'три жълти дюли на прозореца', signIn);
  await page.keyboard.press('Enter');
  await expect(main.getByText('в архива на Жеравна')).toBeVisible();

  // The connection breaks in the middle of the photograph.
  breaks.push('PUT /storage');
  const chooser = page.waitForEvent('filechooser');
  await press(main.getByLabel(/Снимки от телефона/u));
  const photo = { name: 'жътва.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('1234567890') };
  await (await chooser).setFiles(photo);
  await press(button('Изпрати снимките'));
  await expect(main.getByText('Снимките са при нас')).toBeVisible();
  expect(begun).toEqual([{ kind: 'photo', settlement: PLACE.id }]);

  // One question after another. An answer that did not arrive stays, and goes the second time.
  await press(main.getByRole('link', { name: 'Без заглавие' }));
  await question('Какво се вижда?');
  await write(/Кратко заглавие/u, 'Жътва край реката');
  breaks.push('PUT /archive/items/item');
  await press(button('Напред'));
  await expect(main.getByRole('alert')).toContainText('Не успяхме да запазим отговора');
  await press(button('Напред'));
  await question('Кога е било?');
  await write(/с твои думи/u, 'около 1935');
  await press(button('Напред'));
  await question('Къде е било?');
  await expect(main.getByText('Жеравна').first()).toBeVisible();

  // The browser is closed, and somebody goes on the next day.
  await page.goto('about:blank');
  await open(page, `${PAGES.tell.bg.replace(/#.*/u, '')}#${ITEM}`);
  await question('Готово ли е?');
  await expect(main.getByText('Жътва край реката')).toBeVisible();
  await press(button('Промени: Кой е на снимката?'));
  await question('Кой е на снимката?');
  await press(button('Напред'));
  await question('За кого изпращаш снимката?');
  await choose(main.getByLabel('За мен или за моето семейство'));
  await press(button('Напред'));
  await question('Чия е снимката?');
  await choose(main.getByLabel('У мен'));
  await choose(main.getByLabel(/Фотограф, починал/u));
  await write(/Как се казва и какво знаеш/u, 'фотографът от Котел, починал през 1950');
  await press(button('Напред'));
  await question('Може ли да се познае жив човек?');
  await choose(main.getByLabel('Не', { exact: true }));
  await press(button('Напред'));
  await question('Готово ли е?');
  await press(button('Изпрати в архива'));
  await question('Записът е при нас');
  expect(item).toMatchObject({
    state: 'in_review',
    facts: { title: 'Жътва край реката', dated: 'около 1935', holder: 'contributor' },
  });
});
