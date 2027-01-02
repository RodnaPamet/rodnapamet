-- What we answer to a report, and how whoever sent it can object. ADR 0061.

CREATE TYPE "report_outcome" AS ENUM ('not_shown', 'corrected', 'unfounded');
CREATE TYPE "report_letter" AS ENUM ('answer', 'final', 'objection');

ALTER TABLE "report"
  ADD COLUMN "answered_at" TIMESTAMPTZ(3),
  ADD COLUMN "answered_by" UUID,
  ADD COLUMN "outcome" "report_outcome",
  ADD COLUMN "answer" TEXT,
  ADD COLUMN "objected_at" TIMESTAMPTZ(3),
  ADD COLUMN "objection" TEXT,
  ADD COLUMN "reconsidered_at" TIMESTAMPTZ(3),
  ADD COLUMN "reconsidered_by" UUID,
  ADD COLUMN "final_outcome" "report_outcome",
  ADD COLUMN "final_answer" TEXT,
  -- Which letters about it have gone, so that none goes twice.
  ADD COLUMN "letters" "report_letter"[] NOT NULL DEFAULT '{}',
  -- Since when it waits for us: from its first day, or from the objection. Nothing once we have answered.
  ADD COLUMN "waiting_since" TIMESTAMPTZ(3) GENERATED ALWAYS AS (
    CASE WHEN "reconsidered_at" IS NULL THEN
      CASE WHEN "answered_at" IS NULL THEN "created_at" ELSE "objected_at" END
    END
  ) STORED,
  ADD CONSTRAINT "report_is_answered_whole" CHECK (
    num_nonnulls("answered_at", "answered_by", "outcome", "answer") IN (0, 4)
  ),
  ADD CONSTRAINT "report_is_objected_to_whole" CHECK (num_nonnulls("objected_at", "objection") IN (0, 2)),
  ADD CONSTRAINT "report_is_reconsidered_whole" CHECK (
    num_nonnulls("reconsidered_at", "reconsidered_by", "final_outcome", "final_answer") IN (0, 4)
  ),
  ADD CONSTRAINT "report_answer_has_a_few_words" CHECK (char_length("answer") BETWEEN 10 AND 1000),
  ADD CONSTRAINT "report_objection_has_a_few_words" CHECK (char_length("objection") BETWEEN 10 AND 2000),
  ADD CONSTRAINT "report_final_answer_has_a_few_words" CHECK (char_length("final_answer") BETWEEN 10 AND 1000),
  -- Whoever got what they asked for has nothing to object to. The second half is there for an empty outcome.
  ADD CONSTRAINT "report_is_objected_to_when_it_stays" CHECK (
    "objected_at" IS NULL OR ("outcome" <> 'not_shown' AND "answered_at" <= "objected_at" AND "answered_at" IS NOT NULL)
  ),
  ADD CONSTRAINT "report_is_reconsidered_after_the_objection" CHECK (
    "reconsidered_at" IS NULL OR ("objected_at" <= "reconsidered_at" AND "objected_at" IS NOT NULL)
  ),
  -- An objection is looked at by somebody else, and nobody judges what they have brought themselves.
  ADD CONSTRAINT "report_is_reconsidered_by_another" CHECK ("reconsidered_by" NOT IN ("answered_by", "member_id")),
  ADD CONSTRAINT "report_is_not_answered_by_the_contributor" CHECK ("answered_by" <> "member_id");

CREATE INDEX "report_waiting_since_id_idx" ON "report"("waiting_since", "id");

GRANT UPDATE (answered_at, answered_by, outcome, answer, objected_at, objection, reconsidered_at, reconsidered_by,
  final_outcome, final_answer, letters) ON report TO rodnapamet_system;
