import type {
  CorrectionDecision,
  CorrectionsWish,
  CorrectionWish,
  RestorationWish,
  VersionsWish,
} from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as corrections from '@rodnapamet/core/corrections';
import type { SignedIn } from '@rodnapamet/db';
import type { Member, Standing } from '@rodnapamet/domain';
import { openedDatabase } from './database.ts';

const tools = () => ({ database: openedDatabase(), clock: systemClock });

export const openPage = (
  who: { readonly member: Member; readonly standing: Standing | undefined },
  settlement: string,
) => corrections.openPage(who, settlement, tools());

export const suggestCorrection = (member: Member, settlement: string, wish: CorrectionWish) =>
  corrections.suggestCorrection(member, settlement, wish, tools());

export const listOwnCorrections = (member: Member, wish: CorrectionsWish) =>
  corrections.listOwnCorrections(member, wish, tools());

export const listCorrections = (who: SignedIn, wish: CorrectionsWish) =>
  corrections.listCorrections(who, wish, tools());

export const decideCorrection = (who: SignedIn, id: string, decision: CorrectionDecision) =>
  corrections.decideCorrection(who, id, decision, tools());

export const listVersions = (who: SignedIn, settlement: string, wish: VersionsWish) =>
  corrections.listVersions(who, settlement, wish, tools());

export const restoreVersion = (who: SignedIn, settlement: string, wish: RestorationWish) =>
  corrections.restoreVersion(who, settlement, wish, tools());
