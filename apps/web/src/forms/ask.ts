/** What came of a request to our own server, in the words that a page needs. */
export type Answer =
  | { readonly outcome: 'done'; readonly body: unknown }
  /** With the names of the fields in which something is wrong. */
  | { readonly outcome: 'wrong'; readonly fields: readonly string[] }
  | { readonly outcome: Refused };

export type Refused = 'notYou' | 'gone' | 'tooMany' | 'failed';

const REFUSED: Readonly<Record<number, Refused>> = { 401: 'notYou', 404: 'gone', 429: 'tooMany' };

/** Asks our server for something without leaving the page. Never throws. */
export async function ask(
  method: 'GET' | 'POST' | 'DELETE',
  to: string,
  content?: object,
): Promise<Answer> {
  try {
    const response = await fetch(to, {
      method,
      ...(content && {
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(content),
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const outcome = REFUSED[response.status];
    if (outcome) return { outcome };
    const body: unknown = await response.json();
    return response.ok ? { outcome: 'done', body } : wrongFields(body);
  } catch {
    return { outcome: 'failed' };
  }
}

/** Reads them from an error of ours, which names a field as in "body.email". */
function wrongFields(body: unknown): Answer {
  const { error } = body as { error?: { fields?: readonly string[] } };
  const names = error?.fields?.map((field) => field.replace(/^body\./u, '')) ?? [];
  return names.length > 0 ? { outcome: 'wrong', fields: names } : { outcome: 'failed' };
}
