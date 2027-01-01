-- Whether somebody has asked for the text of a file, and whether all of it is there.
CREATE TYPE "reading_state" AS ENUM ('asked', 'done');
ALTER TABLE "archive_file" ADD COLUMN "reading" "reading_state";
ALTER TABLE "archive_file" ADD CONSTRAINT "archive_file_is_read_when_ready"
  CHECK ("reading" IS NULL OR ("state" = 'ready' AND "width" IS NOT NULL));
GRANT UPDATE (reading) ON archive_file TO rodnapamet_system;

-- As before. Now this changes too of a file that we have looked at.
CREATE OR REPLACE TRIGGER archive_file_moves_forward BEFORE UPDATE ON archive_file
  FOR EACH ROW WHEN (row_security_active('archive_file') AND CASE OLD.state
    WHEN 'awaited' THEN NEW.state NOT IN ('awaited', 'arrived')
    WHEN 'arrived' THEN NEW.state = 'awaited'
    ELSE to_jsonb(OLD) - '{hidden,veiled,reading}'::text[]
      <> to_jsonb(NEW) - '{hidden,veiled,reading}'::text[]
  END) EXECUTE FUNCTION refuse_file_change();

-- What a program has read on the pages of a document or a book, apart from their pictures. ADR 0046. It stays as it
-- was read: what people put right gets a place of its own.
CREATE TABLE "archive_text" (
  "file_id" UUID NOT NULL,
  "page" SMALLINT NOT NULL,
  "body" TEXT NOT NULL,
  "hides_number" BOOLEAN NOT NULL,
  CONSTRAINT "archive_text_pkey" PRIMARY KEY ("file_id", "page"),
  CONSTRAINT "archive_text_has_a_page" CHECK ("page" BETWEEN 1 AND 2000),
  CONSTRAINT "archive_text_fits" CHECK (length("body") <= 100000)
);
ALTER TABLE "archive_text" ADD CONSTRAINT "archive_text_file_id_fkey"
  FOREIGN KEY ("file_id") REFERENCES "archive_file"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE archive_text ENABLE ROW LEVEL SECURITY, FORCE ROW LEVEL SECURITY;

-- Nobody has looked at these texts yet, so the site cannot see them. If a contributor hides something else in a
-- picture, the text goes, and the picture is read again.
GRANT SELECT, INSERT, DELETE ON archive_text TO rodnapamet_system;
CREATE POLICY system_sees ON archive_text FOR SELECT TO rodnapamet_system USING (true);
CREATE POLICY system_reads ON archive_text FOR INSERT TO rodnapamet_system
  WITH CHECK (EXISTS (SELECT FROM archive_file WHERE id = file_id AND state = 'ready' AND reading = 'asked'));
CREATE POLICY system_forgets ON archive_text FOR DELETE TO rodnapamet_system USING (true);
CREATE POLICY owner_reads ON archive_text FOR SELECT TO rodnapamet_owner USING (true);
