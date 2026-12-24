-- For which request about personal data somebody of our team did something. No foreign key: the entry stays
-- when the request is deleted.
ALTER TABLE "audit_log" ADD COLUMN "request_id" UUID;
-- The request is the reason to read what stands in it, so no code can open one and leave out which.
ALTER TABLE "audit_log" ADD CONSTRAINT "an_opened_request_is_named" CHECK (
  "action" <> 'request_opened' OR ("member_id" IS NOT NULL AND "request_id" IS NOT NULL)
);

-- To find what was done for a request. Hardly any entry is about one.
CREATE INDEX "audit_log_requests" ON "audit_log"("request_id") WHERE "request_id" IS NOT NULL;

GRANT INSERT (request_id) ON audit_log TO rodnapamet_app, rodnapamet_system;
