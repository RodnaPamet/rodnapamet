# 0023. Accounts of the old site come over with their password, and with an id that never changes

- **Date:** 2026-12-24
- **Decided by:** session, step 3.8
- **Status:** accepted; what happens to accounts whose owner never comes waits for Ivaylo

## Situation

People have accounts on the site before this one, and their recordings hang on them. They should sign in here
with the address and the password they know. That site keeps an address, a free text as a name, a bcrypt hash
of the password, whether the address was confirmed and the day of registration. It never asked for an age.

We will bring the accounts over more than once: in a rehearsal, on the day of the change, and again for
whoever registered there last. In between people sign in here, change their address, or leave for good.

## Decision

- **One command, `pnpm worker old-accounts <file>`,** reads what phpMyAdmin exports. It only says what it
  would do, until somebody adds `--write`. Its report names numbers of accounts, never an address or a name.
- **The id is calculated from the old number,** as a UUID of version 8. So the second import finds what the
  first one brought, and the list of who has left ([ADR 0017](0017-leaving.md)) keeps them away. Whoever
  knows an old number can calculate the id. It opens nothing, and no page shows it to anybody else.
- **An account comes only if its address was confirmed there.** Several with the same address belong to one
  member: the oldest gives the password and the day. Whoever has joined this site before the import keeps
  the account they have here, and the old one is joined to it, because both have shown that the address is
  theirs. The table `old_account` remembers which ones belong to whom, for their recordings (step 5.11).
- **The old password works once more.** At the first sign-in we check it against the old hash and write our
  own in its place, in the same transaction. A hash of another kind does not come, and that member asks for a
  new password by letter.
- **Every sign-in calculates both kinds of hash,** also for an address that we do not know. Otherwise the
  time would tell who had an account on the old site.
- **Before anything else, everybody who comes over fills in their profile.** Without one `may()` allows
  nothing ([ADR 0014](0014-age-and-allowances.md)). The page says that the site is new and links to what we
  keep about them. The name from the old site stands in the field already, and is forgotten once they have
  sent the form. When the terms are written, they are accepted in this same place.
- **A child from the old site is not deleted on the spot.** Whoever turns out to be under 14 gets the 14 days
  of everybody who leaves, because recordings may hang on the account and the date may be a slip.
- **The import writes to nobody.** A letter to everybody at once is a decision of its own.

bcrypt comes from the package [bcrypt](https://www.npmjs.com/package/bcrypt), which brings its programs
ready-made and calculates beside the main thread.

## Other options

- _A new password for everybody._ Safer hashes from the first day, but the oldest members, who lose their way
  easiest, would have to pass through a letter before they see their own recordings.
- _Our own hash around the old one._ No old hash would stay in the database. But the second calculation would
  have to stay in the code for good, where now it goes with the last old hash.
- _`bcryptjs`, which needs no ready-made programs._ It calculates on the main thread. In our test with a
  hundred sign-ins at once the site stood still for so long that a third of them failed.
- _A column with the old number instead of a calculated id._ Then the list of who has left would need the
  number too, and it holds ids and nothing else.

## Consequences

- Every sign-in costs about 50 ms more of one processor, until the last old hash is gone.
- Old passwords may be shorter than ours have to be. They keep working until their owner changes them.
- Whoever opened an account here, left, and had an old one that no import had brought yet, is not recognised:
  nothing joined the two. The next import brings the old account over, and they have to leave once more.
- If somebody joins with the same address in the same moment, the command stops with a mistake. What it has
  brought stays, and running it again brings the rest.
- Pictures of members do not come. They wait until the site has files (step 5.1).
- **Open, for Ivaylo:** whether everybody who comes over gets a letter, and what happens to accounts whose
  owner never comes. We propose a letter, and to delete what nobody has opened a year after it. The old
  hashes and the code for them go at the same time.
