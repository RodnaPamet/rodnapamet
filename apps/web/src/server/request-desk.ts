import type { RequestAnswer, RequestsWish } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as requests from '@rodnapamet/core/data-requests';
import type { SignedIn } from '@rodnapamet/db';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const listRequests = (staff: SignedIn, wish: RequestsWish) =>
  requests.listRequests(staff, wish, tools());

export const readRequest = (staff: SignedIn, id: string) =>
  requests.readRequest(staff, id, tools());

export const extendRequest = (staff: SignedIn, id: string, because: string) =>
  requests.extendRequest(staff, id, because, tools());

export const closeRequest = (staff: SignedIn, id: string, answer: RequestAnswer) =>
  requests.closeRequest(staff, id, answer, tools());

export const reportDeath = (staff: SignedIn, id: string, memberId: string) =>
  requests.reportDeath(staff, id, memberId, tools());

export const copyForHeirs = (staff: SignedIn, id: string, memberId: string) =>
  requests.copyForHeirs(staff, id, memberId, tools());
