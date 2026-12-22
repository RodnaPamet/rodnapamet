-- An old number opens its account to whoever knows the name in it. Nobody may guess for long.
ALTER TABLE "member" ADD COLUMN "wrong_names" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "member" ADD CONSTRAINT "member_wrong_names_are_counted" CHECK ("wrong_names" >= 0);

GRANT UPDATE (wrong_names) ON member TO rodnapamet_system;
