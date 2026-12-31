import { begin } from '@rodnapamet/core/program';
import { SettingsError, siteSettings } from '@rodnapamet/core/settings';
import type { S3Options } from '@rodnapamet/core/files/s3';
import { DOWNLOADS_URL } from '../downloads/address.ts';
import { UPLOADS_URL } from '../uploads/address.ts';
import { once } from './once.ts';

/** Read when the server starts: see instrumentation.ts. A wrong one ends the server there. */
export const settings = once(() => begin(siteSettings));

/**
 * Pages send files to the addresses that the site was built with and show files from there, and from no other. If
 * the server handed out addresses somewhere else, every browser would refuse them and nobody here would learn of
 * it.
 */
export function checkStorage(): void {
  const { uploads, downloads } = settings();
  const problems = [
    ...problemWith('UPLOADS', uploads, UPLOADS_URL),
    ...problemWith('DOWNLOADS', downloads, DOWNLOADS_URL),
  ];
  begin(() => {
    if (problems.length > 0) throw new SettingsError(problems);
  });
}

function problemWith(name: string, given?: S3Options, built?: string): readonly string[] {
  if (!given || !built) return [];
  const isTheSame = new URL(`${given.bucket}/`, given.endpoint).href === built;
  return isTheSame ? [] : [`${name} is not the place in NEXT_PUBLIC_${name}_URL.`];
}
