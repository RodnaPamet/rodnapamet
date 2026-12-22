import { Refusal } from '@rodnapamet/contracts';

/** Only JSON: a form on another site can not send it without asking us first. */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  const text = await readText(request, 'application/json', maxBytes);
  try {
    return JSON.parse(text);
  } catch {
    throw new Refusal('bad_request');
  }
}

/** What a form sends, for the few addresses to which other sites may lead somebody. */
export async function readForm(request: Request, maxBytes: number): Promise<unknown> {
  const text = await readText(request, 'application/x-www-form-urlencoded', maxBytes);
  return Object.fromEntries(new URLSearchParams(text));
}

/** Reads a body of this type, but never more than the limit, whatever the headers promise. */
async function readText(request: Request, wanted: string, maxBytes: number): Promise<string> {
  const [type] = (request.headers.get('content-type') ?? '').split(';');
  if (type?.trim().toLowerCase() !== wanted) throw new Refusal('bad_request');
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of (request.body ?? []) as AsyncIterable<Uint8Array>) {
    size += part.length;
    if (size > maxBytes) throw new Refusal('too_large');
    parts.push(part);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts));
  } catch {
    throw new Refusal('bad_request');
  }
}
