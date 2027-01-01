import { fireEvent, screen, within } from '@testing-library/react';
import { vi } from 'vitest';

/** Stands in for the server, on the pages for our team. */
export const answers = vi.fn<typeof fetch>();

/** Before each test: nobody was here before, and the server has answered nothing. */
export function startAfresh(): void {
  localStorage.clear();
  // Without an event, which would come in the middle of the test.
  history.replaceState(null, '', location.pathname);
  answers.mockReset();
  vi.stubGlobal('fetch', answers);
}

/** What the server answers next. */
export const answer = (status: number, body: object = {}) =>
  answers.mockResolvedValueOnce(Response.json(body, { status }));

/** Method, address and content of the latest request. */
export const asked = () => {
  const [to, about] = answers.mock.lastCall ?? [];
  const content = about?.body && (JSON.parse(about.body as string) as object);
  return [`${about?.method ?? ''} ${to as string}`, ...(content ? [content] : [])];
};

export const addresses = () => answers.mock.calls.map(([to]) => to as string);

export const press = (name: string, where: Pick<typeof screen, 'getByRole'> = screen) => {
  fireEvent.click(where.getByRole('button', { name }));
};

export const fill = (
  label: string | RegExp,
  value: string,
  where: Pick<typeof screen, 'getByLabelText'> = screen,
) => {
  fireEvent.change(where.getByLabelText(label), { target: { value } });
};

export const unfold = (title: string) => {
  fireEvent.click(screen.getByText(title, { selector: 'summary, summary *' }));
};

export const alert = async () => (await screen.findByRole('alert')).textContent;

export const dialog = () => within(screen.getByRole('dialog'));

/** Where the focus is at the very moment at which something appears on the page. */
export const focusWhen = (isThere: () => unknown) =>
  new Promise<Element | null>((resolve) => {
    const watcher = new MutationObserver(() => {
      if (!isThere()) return;
      watcher.disconnect();
      resolve(document.activeElement);
    });
    watcher.observe(document.body, { childList: true, characterData: true, subtree: true });
  });
