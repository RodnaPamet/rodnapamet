import { systemClock } from '@rodnapamet/core/clock';
import * as consents from '@rodnapamet/core/consent';
import { openedDatabase } from './database.ts';
import { settings } from './settings.ts';

const tools = () => ({
  database: openedDatabase(),
  clock: systemClock,
  linkSecret: settings().linkSecret,
});

/** Leaves the last of what a use case needs to this file, so that routes never hold the database. */
const withTools =
  <Asked extends unknown[], Answer>(
    useCase: (...asked: [...Asked, ReturnType<typeof tools>]) => Answer,
  ) =>
  (...asked: Asked): Answer =>
    useCase(...asked, tools());

export const consentsOf = withTools(consents.consentsOf);
export const agree = withTools(consents.agree);
export const agreeToPicture = withTools(consents.agreeToPicture);
export const agreeToRecording = withTools(consents.agreeToRecording);
export const addGiver = withTools(consents.addGiver);
export const takeBackOwn = withTools(consents.takeBackOwn);
export const openSlip = withTools(consents.openSlip);
export const takeBackByCode = withTools(consents.takeBackByCode);
export const consentsOfCaller = withTools(consents.consentsOfCaller);
export const takeBackByTelephone = withTools(consents.takeBackByTelephone);
export const wishForNews = withTools(consents.wishForNews);
export const joinReaders = withTools(consents.joinNews);
