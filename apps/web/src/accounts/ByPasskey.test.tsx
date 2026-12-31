// @vitest-environment jsdom
import { fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { teachPasskeys, unwilling } from '../../tests/device.ts';
import { show } from '../../tests/show.tsx';
import { PasskeyButton } from './PasskeyButton.tsx';
import { ByPasskey } from './ByPasskey.tsx';
import { useSignedIn } from './signed-in.ts';

const ENTER = 'Влез с ключ за достъп';
const QUESTION = { challenge: 'who is it', rpId: 'rodnapamet.bg' };

const answers = vi.fn<typeof fetch>();
const assign = vi.fn();
let device: ReturnType<typeof teachPasskeys>;

beforeEach(() => {
  localStorage.clear();
  answers.mockReset();
  assign.mockReset();
  vi.stubGlobal('fetch', answers);
  vi.stubGlobal('location', { assign });
  device = teachPasskeys();
});

const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));
const press = () => {
  fireEvent.click(screen.getByRole('button', { name: ENTER }));
};

describe('a sign-in with a passkey', () => {
  it('leads back to the page that asked for it', async () => {
    sessionStorage.setItem('came-from', '/prinos#12');
    show(<ByPasskey />);
    answer(201, QUESTION);
    answer(201);
    press();
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('/prinos#12');
    });
  });

  it('opens the profile', async () => {
    show(<ByPasskey />);
    answer(201, QUESTION);
    answer(201);
    press();
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('/moyat-profil');
    });
    expect(device.get).toHaveBeenCalledWith({ publicKey: QUESTION });
    const [to, how] = answers.mock.lastCall ?? [];
    expect(to).toBe('/api/v1/sessions/passkeys');
    expect(JSON.parse(how?.body as string)).toEqual({
      id: 'a-key',
      clientDataJSON: 'asked',
      authenticatorData: 'here',
      signature: 'by hand',
    });
    expect(renderHook(useSignedIn).result.current).toBe(true);
  });

  it('is asked for once at a time', async () => {
    show(<ByPasskey />);
    answers.mockReturnValue(new Promise(() => undefined));
    press();
    fireEvent.click(await screen.findByRole('button', { name: 'Един момент…' }));
    expect(answers).toHaveBeenCalledTimes(1);
  });

  it('has the device forget a key that we do not know', async () => {
    show(<ByPasskey />);
    answer(201, QUESTION);
    answer(404);
    press();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Този ключ вече не важи/u);
    expect(device.signalUnknownCredential).toHaveBeenCalledWith({
      rpId: QUESTION.rpId,
      credentialId: 'a-key',
    });
    expect(assign).not.toHaveBeenCalled();
  });

  it.each([
    ['cannot forget', () => Promise.reject(new Error('no'))],
    ['has never heard of forgetting', undefined],
  ])('says the same on a device that %s', async (_, signalUnknownCredential) => {
    if (signalUnknownCredential) {
      device.signalUnknownCredential.mockImplementation(signalUnknownCredential);
    } else {
      Reflect.deleteProperty(PublicKeyCredential, 'signalUnknownCredential');
    }
    show(<ByPasskey />);
    answer(201, QUESTION);
    answer(404);
    press();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Този ключ вече не важи/u);
  });

  it.each([
    ['has no key, or was stopped', 'NotAllowedError', /Не получихме ключ/u],
    ['was interrupted', 'AbortError', /Не получихме ключ/u],
    ['is in some other trouble', 'SecurityError', /не успяхме/u],
  ])('can be tried again when the device %s', async (_, name, words) => {
    show(<ByPasskey />);
    device.get.mockImplementationOnce(unwilling(name));
    answer(201, QUESTION);
    press();
    expect((await screen.findByRole('alert')).textContent).toMatch(words);
    answer(201, QUESTION);
    answer(201);
    press();
    await waitFor(() => {
      expect(assign).toHaveBeenCalled();
    });
  });

  it('survives an extension that breaks something', async () => {
    show(<ByPasskey />);
    device.get.mockImplementationOnce(() => Promise.reject(new TypeError('null')));
    answer(201, QUESTION);
    press();
    expect((await screen.findByRole('alert')).textContent).toMatch(/не успяхме/u);
  });

  it.each([
    ['the question', [429], /станаха твърде много/u],
    ['the question', [500], /не успяхме/u],
    ['the answer', [201, 429], /станаха твърде много/u],
    ['the answer', [201, 400], /не успяхме/u],
  ])('says what is wrong with %s: %j', async (_, statuses, words) => {
    show(<ByPasskey />);
    for (const status of statuses) answer(status, QUESTION);
    press();
    expect((await screen.findByRole('alert')).textContent).toMatch(words);
    expect(renderHook(useSignedIn).result.current).toBe(false);
  });
});

describe('the button', () => {
  it('is not there in a browser without passkeys', () => {
    vi.stubGlobal('PublicKeyCredential', {});
    show(<ByPasskey />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('waits for the page to work', () => {
    const texts = { enter: ENTER, sending: '', stopped: '', gone: '', tooMany: '', failed: '' };
    const html = renderToStaticMarkup(
      <PasskeyButton paths={{ ask: '', enter: '' }} next="" texts={texts} />,
    );
    expect(html).toMatch(/<button[^>]* disabled=""/u);
  });
});
