-- One of our team looks at an item before everybody sees it. ADR 0058.
CREATE TYPE "review_check" AS ENUM ('words', 'pictures', 'living', 'sound', 'consent', 'rights', 'double');
CREATE TYPE "return_reason" AS ENUM ('living_person', 'consent_doubtful', 'personal_number', 'rights_unclear',
  'facts_unclear', 'poor_quality', 'double', 'not_for_archive', 'other');
CREATE TYPE "item_outcome" AS ENUM ('published', 'sent_back');

-- Who of us is looking at an item, and until when nobody else decides about it.
CREATE TABLE "item_review" (
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "reviewer" UUID NOT NULL,
  "taken_at" TIMESTAMPTZ(3) NOT NULL,
  "until" TIMESTAMPTZ(3) NOT NULL,

  CONSTRAINT "item_review_pkey" PRIMARY KEY ("item_id"),
  CONSTRAINT "item_review_ends" CHECK ("until" > "taken_at"),
  CONSTRAINT "item_review_is_not_by_the_contributor" CHECK ("reviewer" <> "member_id")
);
ALTER TABLE "item_review" ADD CONSTRAINT "item_review_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;
-- The reference from the item asks for it: an item has one of them, or none.
CREATE UNIQUE INDEX "item_review_item_id_member_id_key" ON "item_review"("item_id", "member_id");
CREATE INDEX "item_review_member_id_idx" ON "item_review"("member_id");

-- What one of us has decided about an item. An item that was sent back and sent again has several of them.
CREATE TABLE "item_decision" (
  "id" UUID NOT NULL,
  "item_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "decided_at" TIMESTAMPTZ(3) NOT NULL,
  "decided_by" UUID NOT NULL,
  "outcome" "item_outcome" NOT NULL,
  "checks" "review_check"[] NOT NULL DEFAULT '{}',
  "reasons" "return_reason"[] NOT NULL DEFAULT '{}',
  "words" TEXT,

  CONSTRAINT "item_decision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "item_decision_is_not_by_the_contributor" CHECK ("decided_by" <> "member_id"),
  CONSTRAINT "item_decision_is_published_after_a_look" CHECK (("outcome" = 'published') = ("checks" <> '{}')),
  CONSTRAINT "item_decision_is_sent_back_for_a_reason" CHECK (("outcome" = 'sent_back') = ("reasons" <> '{}')),
  CONSTRAINT "item_decision_is_explained" CHECK ("words" IS NOT NULL OR NOT ("reasons" @> '{other}')),
  CONSTRAINT "item_decision_has_short_words" CHECK (char_length("words") BETWEEN 1 AND 1000)
);
ALTER TABLE "item_decision" ADD CONSTRAINT "item_decision_item_id_member_id_fkey"
  FOREIGN KEY ("item_id", "member_id") REFERENCES "archive_item"("id", "member_id") ON DELETE CASCADE ON UPDATE CASCADE;
CREATE INDEX "item_decision_item_id_decided_at_idx" ON "item_decision"("item_id", "decided_at");
CREATE INDEX "item_decision_member_id_idx" ON "item_decision"("member_id");

-- What waits for us, whatever has waited longest first.
CREATE INDEX "archive_item_waits_for_review" ON "archive_item"("sent_at", "id") WHERE "state" = 'in_review';

ALTER TABLE item_review ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;
ALTER TABLE item_decision ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Who looks at an item is nobody's business but ours. The site itself reads nothing of it.
GRANT SELECT, INSERT, DELETE, UPDATE (reviewer, taken_at, until) ON item_review TO rodnapamet_system;
CREATE POLICY system_keeps ON item_review FOR ALL TO rodnapamet_system USING (true);

-- A decision stays as it was made. The contributor reads what we write to them, but not who of us wrote it.
GRANT SELECT, INSERT ON item_decision TO rodnapamet_system;
CREATE POLICY system_keeps ON item_decision FOR ALL TO rodnapamet_system USING (true);
GRANT SELECT (id, item_id, member_id, decided_at, outcome, reasons, words) ON item_decision TO rodnapamet_app;
CREATE POLICY member_sees ON item_decision FOR SELECT TO rodnapamet_app USING (member_id = viewer_id());

-- What one of us does to an item names the item.
ALTER TABLE "audit_log" ADD CONSTRAINT "a_reviewed_item_is_named" CHECK (
  "action" NOT IN ('review_begun', 'item_published', 'item_sent_back')
    OR ("member_id" IS NOT NULL AND "subject_type" = 'item' AND "subject_id" IS NOT NULL)
);
