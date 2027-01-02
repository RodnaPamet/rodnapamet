import type {
  CorrectionDecision,
  TextCorrectionsWish,
  TextRestoration,
  TextVersionsWish,
  TextWish,
} from '@rodnapamet/contracts';
import type { PageOfItem } from '@rodnapamet/core/archive';
import { systemClock } from '@rodnapamet/core/clock';
import * as texts from '@rodnapamet/core/texts';
import type { SignedIn } from '@rodnapamet/db';
import type { Member } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const openText = (who: SignedIn, page: PageOfItem) => texts.openText(who, page, tools());

export const correctText = (who: SignedIn, page: PageOfItem, wish: TextWish) =>
  texts.correctText(who, page, wish, tools());

export const listTextCorrections = (who: SignedIn, wish: TextCorrectionsWish) =>
  texts.listTextCorrections(who, wish, tools());

export const listOwnTextCorrections = (member: Member, wish: TextCorrectionsWish) =>
  texts.listOwnTextCorrections(member, wish, tools());

export const decideTextCorrection = (who: SignedIn, id: string, decision: CorrectionDecision) =>
  texts.decideTextCorrection(who, id, decision, tools());

export const listTextVersions = (who: SignedIn, page: PageOfItem, wish: TextVersionsWish) =>
  texts.listTextVersions(who, page, wish, tools());

export const restoreText = (who: SignedIn, page: PageOfItem, wish: TextRestoration) =>
  texts.restoreText(who, page, wish, tools());
