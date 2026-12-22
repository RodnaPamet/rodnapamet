import type { ContactMessage } from '@rodnapamet/contracts';
import { receiveContactMessage } from '@rodnapamet/core/contact';
import type { Viewer } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';

/** Keeps a message to us. The worker does the rest. */
export const receiveMessage = (viewer: Viewer, message: ContactMessage) =>
  receiveContactMessage(openedDatabase(), viewer, message);
