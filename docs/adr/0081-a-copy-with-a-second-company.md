# 0081. Every day a locked copy goes to a second company

- **Date:** 2 January 2027
- **Decided by:** Ivaylo (Scaleway), session, step 6.3 (the rest)
- **Status:** accepted

## Situation

Google keeps the database in two buildings and can take it back to any minute of the last seven days. It keeps
every file in several buildings as well. That helps against a broken disk, a fire and our own mistakes. It does not
help if Google closes the account, if somebody gets hold of it and deletes everything, or if a bill goes unpaid
while the one who knows is ill. What families have brought here would then be gone for good. [ADR
0009](0009-hosting.md) therefore asks for a second company before the first real member comes.

## Decision

**A program of its own, the copier, brings everything to Scaleway once a day.** It is a fourth image with
`pg_dump`, `rclone` and a few lines of ours. It runs beside the worker and not in it, because it may read
everything and change nothing. The worker may change much, and never hears of the second company.

- **The database** goes as one file, taken at one moment. Beside it lies a record with the number of rows of each
  table, a sum over what is in them, and the SHA-256 of the file. The record is written last. A copy without one
  may be half of one and does not count.
- **The files** are made the same as ours: what is new goes there, what is gone here goes there too. Every file is
  written once under a name that is never used again, so comparing names and sizes is enough.
- **The list of who and what is gone** goes every hour and is only ever added to. Without it somebody who has left
  us would come back with an older copy.

**Everything is locked before it leaves Google.** `rclone` does it, with a key that Scaleway never gets. Only names
stay readable, and they are ids. So Scaleway holds something that it can not open, and neither can whoever breaks
in there. The key must also lie outside Google, or the copy is worth nothing on the day that it is for.

**No key at Google can destroy the copy.** The copier's key for our files only reads them, and its role in the
database, `rodnapamet_backup`, only reads the tables. At Scaleway its key may add and remove, but every older state
of a file stays there for 33 days, and this key can not change that. If more than 20,000 files are gone from ours
since the day before, it removes none and stops: something may have gone wrong, and a person has time to look.

**It starts every hour, and mostly has little to do.** Whatever has failed is made up for an hour later, and nobody
has to get up for it. Two of them never work at the same time. If none has ended well for six hours, an alarm rings
([ADR 0080](0080-alarms.md)).

**Until there is a place at Scaleway none of this exists at Google.** `up.sh` makes the copier once it finds the
key to that place. The test site works without one: there is nothing in it that anybody would miss.

**What to expect.** If only the database is lost, Google brings it back to within five minutes of the accident. If
Google itself is lost, we have the state of the last night: at most a day is missing. The database is back within
hours, and the files come back over days.

## Rejected

- **Copies with Google only, in another country.** The same account opens both.
- **The worker does it.** Then one program could read everything and also change it, and files that wait for the
  scanner would wait for hours while it copies.
- **Writing the encryption ourselves.** Ten years of other people's mistakes are already repaired in `rclone`, and
  everybody can open such a copy with it, also when none of us is left.
- **Files every hour.** To find out what is new it has to ask for the whole list. At two million items that alone
  would cost about 43 dollars a month. Once a day it costs two.
- **Leaving out the pictures that we draw from the originals.** They can be drawn again, but for a large archive
  that takes weeks. Meanwhile visitors would see nothing.

## Consequences

- There is one more thing that somebody has to keep: the key to the copies, on paper or in a password safe, with
  two people.
- Who has left us is in older copies for up to 35 days. The page "Данни в профила ти" has to say so, and a copy
  that comes back is made to forget them before anybody sees it ([restore.md](../procedures/restore.md)).
- The place at Scaleway, the way back and a monthly trial of it come with the next parts of this step.
- `rclone` and `pg_dump` say in their own words what went wrong. They name ids, tables and answers of the storage,
  and nothing that somebody has written.
- The copier remembers the name of every file while it compares, about a gigabyte for a million of them. Its 4 GB
  are enough until then ([capacity.md](../capacity.md)).
