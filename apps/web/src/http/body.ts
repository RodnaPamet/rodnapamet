import { Refusal } from '@rodnapamet/contracts';

/** Reads the body as JSON, but never more than the limit, whatever the headers promise. */
export async function readJson(request: Request, maxBytes: number): Promise<unknown> {
  // Only JSON: a form on another site can not send it without asking us first.
  const type = request.headers.get('content-type') ?? '';
  if (!/^application\/json\s*(?:;|$)/iu.test(type)) throw new Refusal('bad_request');
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of (request.body ?? []) as AsyncIterable<Uint8Array>) {
    size += part.length;
    if (size > maxBytes) throw new Refusal('too_large');
    parts.push(part);
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(parts)));
  } catch {
    throw new Refusal('bad_request');
  }
}
