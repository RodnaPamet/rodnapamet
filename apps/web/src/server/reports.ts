import type { Objection, Report } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as reports from '@rodnapamet/core/reports';
import { openedDatabase } from './database.ts';
import { settings } from './settings.ts';

const tools = () => ({
  database: openedDatabase(),
  clock: systemClock,
  linkSecret: settings().linkSecret,
});

/** Keeps what somebody says about an item. The worker writes the letters. */
export const sendReport = (report: Report) => reports.sendReport(report, tools());

export const openReceipt = (token: string) => reports.openReceipt(token, tools());

/** Keeps what somebody says to our answer. The worker tells our team. */
export const objectToAnswer = (objection: Objection) => reports.objectToAnswer(objection, tools());
