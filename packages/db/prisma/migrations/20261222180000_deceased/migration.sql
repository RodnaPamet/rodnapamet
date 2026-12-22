ALTER TYPE "account_notice_kind" ADD VALUE 'death_reported';

-- departure: one that began because the family told us of a death names their request. The request may go
-- before the account does, when it came from the address of the account itself.
ALTER TABLE "departure" ADD COLUMN "request_id" UUID;
CREATE INDEX "departure_request_id_idx" ON "departure"("request_id");
ALTER TABLE "departure" ADD CONSTRAINT "departure_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "data_request"("id") ON DELETE SET NULL ON UPDATE CASCADE;
