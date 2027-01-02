import type {
  CoverWish,
  DeathConfirmation,
  DeathsWish,
  ReviewDecision,
  ReviewsWish,
  SealWish,
  TakedownWish,
} from '@rodnapamet/contracts';
import { systemClock } from '@rodnapamet/core/clock';
import * as reviews from '@rodnapamet/core/reviews';
import type { SignedIn } from '@rodnapamet/db';
import { links } from './archive.ts';
import { openedDatabase } from './database.ts';
import { coveredAt, speakersOf, withDecidedAt, withGivenAt } from './told.ts';

/** What is told of an item can be read without any storage. */
const tools = () => ({ database: openedDatabase(), clock: systemClock });

const written = (time: Date | null) => time?.toISOString() ?? null;

export const listReviews = async (staff: SignedIn, wish: ReviewsWish) =>
  reviews.listReviews(staff, wish, tools());

export const takeReview = async (staff: SignedIn, id: string) => ({
  until: (await reviews.takeReview(staff, id, tools())).toISOString(),
});

export const giveBackReview = (staff: SignedIn, id: string) =>
  reviews.giveBackReview(staff, id, tools());

export const openReview = async (staff: SignedIn, id: string) => {
  const item = await reviews.openReview(staff, id, tools());
  return {
    ...item,
    until: item.until.toISOString(),
    sentAt: item.sentAt.toISOString(),
    notBefore: written(item.notBefore),
    hiddenAt: written(item.hiddenAt),
    takedown: item.takedown && {
      ...item.takedown,
      takenDownAt: item.takedown.takenDownAt.toISOString(),
    },
    covered: coveredAt(item.covered),
    consents: item.consents.map(withGivenAt),
    interview: item.interview && { ...item.interview, speakers: speakersOf(item.interview) },
    decisions: item.decisions.map(withDecidedAt),
  };
};

export const wayToReviewed = (staff: SignedIn, part: reviews.ReviewedPart) =>
  reviews.wayToReviewed(staff, part, { ...tools(), links: links() });

export const readReviewed = (staff: SignedIn, page: reviews.PageInReview) =>
  reviews.readReviewed(staff, page, tools());

export const coverInReview = (staff: SignedIn, id: string, wish: CoverWish) =>
  reviews.coverInReview(staff, id, wish, tools());

export const decideReview = (staff: SignedIn, id: string, decision: ReviewDecision) =>
  reviews.decideReview(staff, id, decision, tools());

export const takeDown = (staff: SignedIn, wish: TakedownWish) =>
  reviews.takeDown(staff, wish, tools());

export const sealItem = (staff: SignedIn, wish: SealWish) => reviews.sealItem(staff, wish, tools());

export const listDeaths = (staff: SignedIn, wish: DeathsWish) =>
  reviews.listDeaths(staff, wish, tools());

export const openDeath = (staff: SignedIn, id: string) => reviews.openDeath(staff, id, tools());

export const confirmDeath = (staff: SignedIn, id: string, confirmation: DeathConfirmation) =>
  reviews.confirmDeath(staff, { id, ...confirmation }, tools());
