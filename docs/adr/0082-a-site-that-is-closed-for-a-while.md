# 0082. The site can be closed for a while

- **Date:** 2 January 2027
- **Decided by:** session, step 6.3 (the third part)
- **Status:** accepted

## Situation

Twice the real site must not be open although it runs. While the database comes back from an older copy, people who
have left us are in it again for some minutes (ADR 0081). And before the accounts of the old site have come over,
nobody may make a new one there for the same address. Somebody of ours has to look at the site in both cases before
visitors do. So far only the test site could ask for a password, and the browser then shows a bare window that
explains nothing.

## Decision

**With the setting `CLOSED_PASSWORD` everybody sees a page of ours that says the site is closed for a while.** It
comes in both languages, whichever address somebody opens, with the status 503, so that search engines keep what
they know and come back. The API answers "a part of the service is down", which the app will show in its own words.
Whoever knows the password types it at `/enter` and then sees the site as it is. Nothing of it is asked on the page
itself: a visitor would take the window for something that they have forgotten.

**One command closes and opens it:** `deploy/google/show.sh <project> closed` and `open`. Closing is done at once,
whatever state the site is in. Opening works as a new version does: a tenth of the visitors first, and back to
closed if anything is wrong.

**It stays as it is until somebody says otherwise.** A new version, an earlier one and changed settings leave a
closed site closed. Otherwise a merge in the middle of a restore would open it.

**A closed site needs no database.** It has to start while the database is away, so `/api/v1/ready` says yes
without asking it. An open one does not start without the database, so nobody can open the site too early.

**The real site begins closed.** Somebody looks at it first and opens it on the day when the name leads there.

## Rejected

- **A page at the front door of Google.** It would also work if all of our programs were broken. But nobody could
  look behind it with a password, the test site has no front door to try it with, and there would be a second
  design to keep.
- **The password of the test site on the real one.** It closes too, but shows visitors a window that asks them for
  something they can not have.
- **Letting people read and not write.** While a copy is being brought back, reading is exactly what would show
  somebody who has left.

## Consequences

Two alarms ring while it is closed: "The site does not answer" on the real site, and "Requests break". That is
meant: a site that somebody forgot to open should not be quiet. They stop by themselves once it is open.

The password is made by OpenTofu like the other secrets and is there from the beginning. Whoever could read the
password of the test site can read it. It is replaced like the others, by a new version of the secret.
