import type { ReportAnswer, ReportsWish } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as reports from '@rodnapamet/core/reports';
import type { SignedIn } from '@rodnapamet/db';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const listReports = (staff: SignedIn, wish: ReportsWish) =>
  reports.listReports(staff, wish, tools());

export const readReport = (staff: SignedIn, id: string) => reports.readReport(staff, id, tools());

/** The worker writes to whoever reported. */
export const answerReport = (staff: SignedIn, id: string, answer: ReportAnswer) =>
  reports.answerReport(staff, { id, ...answer }, tools());
