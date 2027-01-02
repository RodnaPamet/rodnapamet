import type { RecognitionDecision, RecognitionsWish, RecognitionWish } from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as recognitions from '@rodnapamet/core/recognitions';
import type { SignedIn } from '@rodnapamet/db';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const recogniseSomebody = (who: SignedIn, item: string, wish: RecognitionWish) =>
  recognitions.recogniseSomebody(who, item, wish, tools());

export const listOwnRecognitions = (who: SignedIn, item: string) =>
  recognitions.listOwnRecognitions(who, item, tools());

export const takeRecognitionBack = (
  who: SignedIn,
  which: { readonly item: string; readonly id: string },
) => recognitions.takeRecognitionBack(who, which, tools());

export const listRecognitions = (who: SignedIn, wish: RecognitionsWish) =>
  recognitions.listRecognitions(who, wish, tools());

export const answerRecognition = (who: SignedIn, id: string, { isRight }: { isRight: boolean }) =>
  recognitions.answerRecognition(who, { id, isRight }, tools());

export const listRecognitionsToDecide = (staff: SignedIn, wish: RecognitionsWish) =>
  recognitions.listRecognitionsToDecide(staff, wish, tools());

export const openRecognition = (staff: SignedIn, id: string) =>
  recognitions.openRecognition(staff, id, tools());

export const decideRecognition = (staff: SignedIn, id: string, decision: RecognitionDecision) =>
  recognitions.decideRecognition(staff, { id, ...decision }, tools());
