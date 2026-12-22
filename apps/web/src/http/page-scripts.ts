import { createHash } from 'node:crypto';

export const POLICY = 'content-security-policy';

/** Names one script by its content. One changed letter makes it another script. */
export const hashOf = (script: string) =>
  `'sha256-${createHash('sha256').update(script).digest('base64')}'`;

/** The scripts that stand in the page itself. We write every page, so their form is known. */
const INLINE = /<script(?![^>]*\ssrc=)[^>]*>(.*?)<\/script>/gsu;

/** Allows exactly the scripts that a finished page has now, and none that gets into it later. */
export function scriptsOf(html: string): string {
  const hashes = new Set(Array.from(html.matchAll(INLINE), ([, script = '']) => hashOf(script)));
  return ["script-src 'self'", ...hashes].join(' ');
}
