-- Numbers go to somebody else some time after their owner has left them, so we need to know when a code
-- last arrived. For members who are here already we take today, because their real day is not known.
ALTER TABLE "member" ADD COLUMN "phone_proved_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

GRANT UPDATE (phone_proved_at) ON member TO rodnapamet_system;
