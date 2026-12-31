import type { Task } from '@rodnapamet/contracts/task';

/** What came of a request to our own server, in the words that a page needs. */
export type Answer =
  | { readonly outcome: 'done'; readonly body: unknown }
  /** With the names of the fields in which something is wrong. */
  | { readonly outcome: 'wrong'; readonly fields: readonly string[] }
  /**
   * "half": the id of a sign-in that still needs a code from an app, if that is all that is missing.
   * "duplicateOf": the item that has the same file already.
   */
  | { readonly outcome: Refused; readonly half?: string; readonly duplicateOf?: string };

export type Refused = 'notYou' | 'gone' | 'taken' | 'tooMany' | 'failed';

const REFUSED: Readonly<Record<number, Refused>> = {
  401: 'notYou',
  404: 'gone',
  409: 'taken',
  429: 'tooMany',
};

/** Asks our server for something without leaving the page. Never throws. */
export async function ask(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  to: string,
  content?: object,
): Promise<Answer> {
  const send = (more?: Record<string, string>) =>
    fetch(to, {
      method,
      ...(content && {
        headers: { 'content-type': 'application/json', ...more },
        body: JSON.stringify(content),
      }),
      signal: AbortSignal.timeout(20_000),
    });
  try {
    let response = await send();
    if (response.status === TASK_REQUIRED) response = await send(await answerTo(response));
    if (response.ok) return { outcome: 'done', body: await response.json() };
    // Something between us and the server may refuse in its own words.
    const { error } = (await response.json().catch(() => ({}))) as { error?: OurError };
    const outcome = REFUSED[response.status];
    if (!outcome) return wrongFields(error);
    return {
      outcome,
      ...(error?.secondStep && { half: error.secondStep.id }),
      ...(error?.duplicateOf && { duplicateOf: error.duplicateOf }),
    };
  } catch {
    return { outcome: 'failed' };
  }
}

const TASK_REQUIRED = 428;

/** Somebody asks suspiciously often, so the device has to do something for it first: see ADR 0012. */
async function answerTo(response: Response) {
  const { error } = (await response.json()) as { error: { task: Task } };
  // Hardly anybody needs it, so no page brings it along.
  const { solveTask, TASK_ANSWER } = await import('@rodnapamet/contracts/task');
  return { [TASK_ANSWER]: await solveTask(error.task) };
}

interface OurError {
  readonly fields?: readonly string[];
  readonly secondStep?: { readonly id: string };
  readonly duplicateOf?: string;
}

/** Reads them from an error of ours, which names a field as in "body.email". */
function wrongFields(error?: OurError): Answer {
  const names = error?.fields?.map((field) => field.replace(/^body\./u, '')) ?? [];
  return names.length > 0 ? { outcome: 'wrong', fields: names } : { outcome: 'failed' };
}
