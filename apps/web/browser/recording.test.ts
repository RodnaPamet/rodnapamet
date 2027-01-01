import { EXAMPLES } from '@rodnapamet/db/testing/examples';
import { expect, type Page, type Request } from '@playwright/test';
import type { DraftWish, OpenedText, OwnItemPage, RecordingConsent } from '@rodnapamet/contracts';
import type { WholeInterview } from '../src/contribute/recording/interview.ts';
import { onKeyboard, onPhone } from './hands.ts';
import { open, PAGES, test } from './site.ts';
import { obstacles } from './tools.ts';

const ITEM = '018f0000-0000-7000-8000-000000000407';
const FILE = '018f0000-0000-7000-8000-000000000408';
const SECONDS = 90;
const RATE = 8000;

/** A minute and a half in which nobody says anything, as a WAV file. */
function silence(): Buffer {
  const samples = SECONDS * RATE;
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE, 28);
  head.writeUInt16LE(1, 32);
  head.writeUInt16LE(8, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples, 40);
  return Buffer.concat([head, Buffer.alloc(samples, 128)]);
}

/** As a storage answers. Without pieces a browser can not go to another place in a sound. */
function piece(sound: Buffer, range = 'bytes=0-') {
  const [from = 0, to = sound.length - 1] = (range.match(/\d+/gu) ?? []).map(Number);
  return {
    status: 206,
    contentType: 'audio/wav',
    headers: {
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${String(from)}-${String(to)}/${String(sound.length)}`,
    },
    body: sound.subarray(from, to + 1),
  };
}

/** Takes the place of our server and its storage, and keeps what one member gives: a single recording. */
async function archive(page: Page) {
  let hasArrived = false;
  let said = '';
  const item: OwnItemPage = {
    ...{ state: 'draft', changedAt: '2026-12-22T07:00:00.000Z', places: [], mentions: [] },
    ...{ consents: [], giver: null, givers: [], decision: null },
    interview: {
      form: null,
      story: null,
      chapters: [],
      speakers: [],
      homes: [],
      written: [],
      hasProgram: false,
    },
    files: [
      {
        ...{ id: FILE, type: 'audio/wav', size: 10, state: 'ready', hidden: [], muted: [] },
        ...{ views: ['original', 'sound'], seconds: SECONDS, wave: [20, 250, 120] },
      },
    ],
    facts: {
      ...{ kind: 'audio', title: null, description: null, dated: null, date: null },
      ...{ settlements: [], holder: null, institution: null, source: null, rights: null },
      ...{ rightsNote: null, language: null, showsLiving: null },
    },
  };
  const begun: unknown[] = [];
  const consents: RecordingConsent[] = [];
  const talk = () => {
    if (!item.interview) throw new Error('It is a talk.');
    return item.interview;
  };
  const onItsWay = () => ({
    ...{ id: FILE, state: hasArrived ? 'arrived' : 'awaited', missing: hasArrived ? [] : [1] },
  });
  const answers: Readonly<Record<string, (request: Request) => object>> = {
    'GET /account/items': () => {
      const { state, changedAt, facts } = item;
      const line = { id: ITEM, kind: 'audio', title: facts.title, first: null, state, changedAt };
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
    'PUT /archive/items/item/interview': (request) => {
      const { speakers, muted, ...told } = request.postDataJSON() as WholeInterview;
      const agreed = new Map(talk().speakers.map(({ who, consent }) => [who.id, consent]));
      Object.assign(talk(), told, {
        speakers: speakers.map((who) => ({ who, consent: agreed.get(who.id) ?? null })),
      });
      for (const file of item.files) {
        Object.assign(file, { muted: muted.find((one) => one.file === file.id)?.moments ?? [] });
      }
      return {};
    },
    'POST /archive/items/item/speakers/speaker/consent': (request) => {
      const consent = request.postDataJSON() as RecordingConsent;
      consents.push(consent);
      const { way, heard } = consent;
      const given = { way, heard, givenAt: '2026-12-22T07:30:00.000Z', isNamed: false };
      for (const speaker of talk().speakers) {
        Object.assign(speaker, { consent: { ...given, worth: 'stands' } });
      }
      return { code: '123456789012' };
    },
    'GET /archive/items/item/files/file/transcript': () => ({ text: said }),
    'PUT /archive/items/item/files/file/transcript': (request) => {
      said = (request.postDataJSON() as { text: string }).text;
      return {};
    },
    'POST /archive/items/item/sending': () => {
      Object.assign(item, { state: 'in_review' });
      return {};
    },
  };
  const sound = silence();
  await page.route('/api/v1/**', async (route, request) => {
    const { pathname } = new URL(request.url());
    const what = `${request.method()} ${pathname.replace('/api/v1', '')}`
      .replace(ITEM, 'item')
      .replace(FILE, 'file')
      .replace(/speakers\/[^/]+/u, 'speakers/speaker');
    if (what === 'GET /archive/files/file/views/sound') {
      return route.fulfill(piece(sound, request.headers()['range']));
    }
    const answer = answers[what];
    return answer ? route.fulfill({ json: answer(request) }) : route.fallback();
  });
  return { item, begun, consents, said: () => said };
}

/** Step 5.6 of the roadmap: with a keyboard only, and on a phone. */
test('somebody sends a talk with their grandmother and writes down that she agrees', async ({
  page,
  isMobile,
}) => {
  test.setTimeout(60_000);
  const { goTo, press, choose } = isMobile ? onPhone : onKeyboard(page);
  const { item, begun, consents, said } = await archive(page);
  const main = page.getByRole('main');
  const button = (name: string | RegExp) => main.getByRole('button', { name, exact: true });
  const write = async (label: string | RegExp, words: string) => {
    await goTo(main.getByLabel(label));
    await page.keyboard.type(words);
  };
  const question = async (name: string) => {
    await expect(main.getByRole('heading', { name })).toBeVisible();
    expect(await obstacles(page)).toEqual([]);
  };

  // First how one records somebody, and then the recording.
  await open(page, PAGES.contribute.bg);
  await choose(main.getByLabel(/^Запис на разговор/u));
  await press(main.getByRole('link', { name: 'как да го запишеш' }));
  await question('Разговор с близък');
  await page.goBack();
  await choose(main.getByLabel(/^Запис на разговор/u));
  const chooser = page.waitForEvent('filechooser');
  await press(main.getByLabel(/^Звукозапис от телефона/u));
  const talk = { name: 'баба.wav', mimeType: 'audio/wav', buffer: Buffer.from('1234567890') };
  await (await chooser).setFiles(talk);
  await press(button('Изпрати файловете'));
  await expect(main.getByText('Файловете са при нас')).toBeVisible();
  expect(begun).toEqual([{ kind: 'audio' }]);

  await press(main.getByRole('link', { name: 'Без заглавие' }));
  await question('Как да се казва записът?');
  await write(/Кратко заглавие/u, 'Баба Донка разказва за седянките');
  await press(button('Напред'));
  await question('Какъв е разговорът?');
  await choose(main.getByLabel(/^Отговори на въпросите/u));
  await press(button('Напред'));

  // The recording can be heard, and a moment in it becomes the beginning of a chapter.
  await question('За какво се говори?');
  const place = main.getByLabel('Място в записа');
  await press(button('Пусни'));
  await expect.poll(async () => Number(await place.inputValue())).toBeGreaterThan(0);
  await press(button('Спри'));
  await press(button('15 секунди напред'));
  await press(button(/^Отбележи тема на 0:1\d$/u));
  const chapters = main.getByRole('list', { name: 'Отбелязани теми' });
  await expect(chapters).toContainText('Тайната на здравото семейство');
  await press(button('Напред'));
  await question('Кога е записан?');
  await press(button('Напред'));
  await question('За кое място се говори?');
  await press(button('Напред'));

  await question('Кой говори?');
  await goTo(main.getByLabel('Каква е връзката ви?'));
  await main.getByLabel('Каква е връзката ви?').selectOption('grandparent');
  await write(/^Как се казва\?/u, 'баба Донка');
  await write(/^На колко години е в записа\?/u, '84');
  await press(button('Добави човека'));
  await press(button('Напред'));
  await question('Кой е съгласен?');
  await press(button('Запиши съгласието на баба Донка'));
  await choose(main.getByLabel(/^Чува се в записа/u));
  await press(button(/^Съгласието започва на/u));
  await press(button('15 секунди напред'));
  await press(button(/^Съгласието свършва на/u));
  await press(button('Запиши съгласието'));
  await question('Дай тази бележка на човека');
  await press(button('Бележката е дадена'));
  await expect(main.getByText(/^Съгласие на глас/u)).toBeVisible();
  expect(consents).toMatchObject([{ purpose: 'recording', way: 'spoken', heard: { file: FILE } }]);
  await press(button('Напред'));

  await question('За кого се говори?');
  await press(button('Напред'));
  await question('Чий е записът?');
  await choose(main.getByLabel('У мен'));
  await choose(main.getByLabel(/^Аз или човек от семейството ми/u));
  await press(button('Напред'));
  await question('Говори ли се за друг жив човек?');
  await choose(main.getByLabel('Да, или може би'));
  await press(button('Напред'));

  // A neighbour is talked about, and nobody else hears that.
  await question('Какво да не се чува?');
  await press(button('15 секунди назад'));
  await press(button(/^Тишината започва на/u));
  await press(button('15 секунди напред'));
  await press(button(/^Заглуши от/u));
  await expect(main.getByRole('list', { name: 'Заглушени места' })).toBeVisible();
  await question('Какво да не се чува?');
  await press(button('Напред'));

  // What they say can be written down with the times at which it is said.
  await question('Какво се казва в записа?');
  await press(button(/^Сложи времето 0:\d\d$/u));
  await page.keyboard.type('Добър ден, бабо!');
  await press(button('Напред'));
  expect(said()).toMatch(/^0:\d\d Добър ден, бабо!$/u);
  await question('Готово ли е?');
  await press(button('Изпрати в архива'));
  await question('Записът е при нас');
  expect(item).toMatchObject({
    state: 'in_review',
    facts: { title: 'Баба Донка разказва за седянките', rights: 'own_work' },
    interview: { form: 'values', chapters: [{ question: 1 }], speakers: [{ who: { age: 84 } }] },
  });
  expect(item.files[0]?.muted).toHaveLength(1);
});

test('somebody finds a song by its words, listens to it and corrects what is written of it', async ({
  page,
  isMobile,
}) => {
  const { goTo, press } = isMobile ? onPhone : onKeyboard(page);
  const main = page.getByRole('main');
  const sound = silence();
  await page.route('/api/v1/archive/items/*/parts/*/sound', (route, request) =>
    route.fulfill(piece(sound, request.headers()['range'])),
  );
  const heard = () =>
    expect.poll(async () => Number(await main.getByLabel('Място в записа').inputValue()));

  // The song is at the beginning of the second part. The page comes from our server with its database.
  await open(page, PAGES.talk.bg);
  await goTo(main.getByLabel('Търсене в казаното'));
  await page.keyboard.type('мащерка');
  await page.keyboard.press('Enter');
  await press(main.getByRole('link', { name: 'Част 2, 0:18' }));
  const line = main.getByRole('link', { name: 'Слушайте от 0:18' });
  await expect(line).toBeVisible();
  expect(await obstacles(page)).toEqual([]);
  await press(line);
  await heard().toBeGreaterThanOrEqual(18);

  const toCorrect = main.getByRole('link', { name: 'Поправете текста' });
  await expect(toCorrect).toHaveAttribute('href', `/popravka/tekst#${EXAMPLES.talk}/2`);
  const sent: unknown[] = [];
  const text = '0:18 Мащерка бера, мале ле';
  const opened: OpenedText = {
    item: { id: EXAMPLES.talk, title: 'За билките', language: 'bg', pages: 2 },
    ...{
      number: 2,
      size: { width: 1, height: 1 },
      sound: { part: 2, seconds: 90, from: 0, to: 90 },
    },
    ...{ version: 1, text, isChecked: false, takesEffect: false, canDecide: false, own: null },
  };
  await page.route('/api/v1/archive/items/*/pages/2/correction', (route) =>
    route.fulfill({ json: opened }),
  );
  await page.route('/api/v1/archive/items/*/pages/2/corrections', (route, request) => {
    sent.push(request.postDataJSON());
    return route.fulfill({ json: { state: 'waiting' } });
  });
  await press(toCorrect);
  const field = main.getByLabel('Какво се казва');
  await expect(field).toHaveValue(text);
  expect(await obstacles(page)).toEqual([]);
  await press(main.getByRole('button', { name: 'Пусни', exact: true }));
  await heard().toBeGreaterThan(0);
  await goTo(field);
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(', мащерка бера');
  await press(main.getByRole('button', { name: 'Изпрати' }));
  await expect(main.getByText(/^Благодарим! Поправката чака/u)).toBeVisible();
  expect(sent).toEqual([{ version: 1, text: `${text}, мащерка бера`, isWhole: false }]);
});
