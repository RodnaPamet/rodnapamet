import type { DataRequest } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as requests from '@rodnapamet/core/data-requests';
import type { Viewer } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';
import { settings } from './settings.ts';

const tools = () => ({
  database: openedDatabase(),
  clock: systemClock,
  linkSecret: settings().linkSecret,
});

/** Keeps a request about personal data. The worker does the rest. */
export const receiveRequest = (viewer: Viewer, asked: DataRequest) =>
  requests.receiveRequest(viewer, asked, tools());

export const confirmRequest = (token: string) => requests.confirmRequest(token, tools());
