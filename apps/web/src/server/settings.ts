import { begin } from '@rodnapamet/core/program';
import { SettingsError, siteSettings } from '@rodnapamet/core/settings';
import { UPLOADS_URL } from '../uploads/address.ts';
import { once } from './once.ts';

/** Read when the server starts: see instrumentation.ts. A wrong one ends the server there. */
export const settings = once(() => begin(siteSettings));

/**
 * Pages send files to the address that the site was built with, and to no other. If the server handed out
 * addresses somewhere else, every browser would refuse them and nobody here would learn of it.
 */
export function checkUploads(): void {
  const { uploads } = settings();
  begin(() => {
    if (!uploads || !UPLOADS_URL) return;
    if (new URL(`${uploads.bucket}/`, uploads.endpoint).href !== UPLOADS_URL) {
      throw new SettingsError(['UPLOADS is not the place in NEXT_PUBLIC_UPLOADS_URL.']);
    }
  });
}
