import { begin } from '@rodnapamet/core/program';
import { siteSettings } from '@rodnapamet/core/settings';
import { once } from './once.ts';

/** Read when the server starts: see instrumentation.ts. A wrong one ends the server there. */
export const settings = once(() => begin(siteSettings));
