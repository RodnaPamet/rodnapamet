-- "Who is second from the left?" A member says who somebody in the picture of somebody else was. ADR 0073.

ALTER TYPE "notification_kind" ADD VALUE 'person_recognised';
ALTER TYPE "notification_kind" ADD VALUE 'recognition_accepted';
ALTER TYPE "notification_kind" ADD VALUE 'recognition_declined';

CREATE TYPE "recognised_from" AS ENUM ('relative', 'acquaintance', 'told', 'written');

-- Only what waits is here. Once it is right it is in "person_mention", and what is not right is nowhere. Without the
-- picture nobody can tell any more who is at this place of it.
CREATE TABLE "recognition" (
  "id" UUID NOT NULL,
  "file_id" UUID NOT NULL,
  "member_id" UUID NOT NULL,
  "name" TEXT NOT NULL,
  "born_in" SMALLINT,
  "died_in" SMALLINT,
  "x" SMALLINT NOT NULL,
  "y" SMALLINT NOT NULL,
  "known_from" "recognised_from" NOT NULL,
  "sent_at" TIMESTAMPTZ(3) NOT NULL,
  "agreed_at" TIMESTAMPTZ(3),

  CONSTRAINT "recognition_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recognition_name_fits" CHECK (length("name") BETWEEN 1 AND 150),
  CONSTRAINT "recognition_years_are_in_order" CHECK ("born_in" > 0 AND "died_in" > 0 AND "born_in" <= "died_in"),
  CONSTRAINT "recognition_is_in_the_picture" CHECK ("x" BETWEEN 0 AND 1000 AND "y" BETWEEN 0 AND 1000),
  CONSTRAINT "recognition_is_agreed_to_later" CHECK ("agreed_at" >= "sent_at")
);
ALTER TABLE "recognition" ADD CONSTRAINT "recognition_file_id_fkey"
  FOREIGN KEY ("file_id") REFERENCES "archive_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recognition" ADD CONSTRAINT "recognition_member_id_fkey"
  FOREIGN KEY ("member_id") REFERENCES "member"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE INDEX "recognition_file_id_idx" ON "recognition"("file_id");
CREATE INDEX "recognition_member_id_sent_at_idx" ON "recognition"("member_id", "sent_at");

ALTER TABLE recognition ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Who may read it depends on who has brought the picture and on what our team may review, and no policy can tell that.
-- So the site itself neither reads nor writes it.
GRANT SELECT, INSERT, DELETE, UPDATE (agreed_at) ON recognition TO rodnapamet_system;
CREATE POLICY system_keeps ON recognition FOR ALL TO rodnapamet_system USING (true);

-- What is right becomes a mention, with the word of our team from the first moment.
GRANT INSERT (id, item_id, member_id, role, name, declared, declared_by, confirmed_by, born_in, died_in, x, y)
  ON person_mention TO rodnapamet_system;

-- Whoever of our team reads or decides it stands in the record with the item.
ALTER TABLE "audit_log" ADD CONSTRAINT "a_recognition_names_its_item" CHECK (
  "action" NOT IN ('recognition_opened', 'recognition_confirmed', 'recognition_declined')
    OR ("member_id" IS NOT NULL AND "subject_type" = 'item' AND "subject_id" IS NOT NULL)
);
