-- Whoever speaks in a recording agrees to it, and separately to having their name beside it. For somebody who has died
-- the family agrees. A new word can only be used once it has been written, so the rest is in the next migration.
ALTER TYPE "consent_purpose" ADD VALUE 'named';
ALTER TYPE "consent_purpose" ADD VALUE 'remembered';
