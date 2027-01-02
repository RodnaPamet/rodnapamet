# 0040. Where the originals stay, and how anybody gets to see a file

- **Date:** 31 December 2026
- **Decided by:** session, step 5.3
- **Status:** accepted

## Situation

An original is what a family has given us, and what we want to have in fifty years. It also tells more than anybody
wants to tell everybody: the garden, the telephone, sometimes a name. The copies on our pages are harmless ([ADR
0039](0039-copies-for-the-pages.md)), but only those of published items are for everybody, and an item can be
hidden from one minute to the next. Our server must not carry the pictures itself: a page with forty of them would
keep it busy, and what strangers have sent should never come from our own address.

## Decision

- **A file that has passed every check moves to the storage of what stays**: the original to `originals/<id>`, as
  it was sent and down to the last byte, and its copies to `copies/<id>/<name>`. It leaves the bucket of arrivals.
  If the worker dies in between, the file is in both until the next worker has gone on.
- **The database keeps the ordinary SHA-256 of each original.** The storage compares it when the file arrives, and
  anybody can compare it in fifty years.
- **An original is never changed and never replaced.** The storage refuses a second file under the same key.
- **Whoever deletes the row of a file deletes the file and its copies**: the worker hears of it within seconds. The
  storage keeps a deleted original for 30 more days, in which only an administrator can bring it back, and then it
  is gone for good. So 35 days after an erasure nothing is left, also in the backups. That is a rule of the bucket
  and is set where the bucket is made.
- **A page names our address, and that leads to the storage.** `GET /api/v1/archive/files/{id}/views/{name}` asks
  the database each time whether this viewer may see this file at this moment. Then it leads the browser on, with
  an address that the storage accepts for five minutes and for this one file.
- **Who may see it:** everybody the copies of a published item; the member who has sent it always everything of it.
  The original goes to nobody else, and as something to save, not to open. What our team sees while it reviews
  comes with step 5.7.
- **Whoever may not see a file hears the same as about one that never was.**
- **The storage has an address of its own.** Whatever strangers have put into a file, a browser never takes it for
  a part of our site, and sends it no cookie of ours.
- **The site can only read there** (`DOWNLOADS` in [settings.md](../settings.md)). Its key writes nothing and opens
  no other bucket.

## Rejected

- **Links in the pages themselves**: our pages are kept for ten minutes and longer, and the links in them would
  have ended by then.
- **A public folder for what is published**: whoever has the address would keep it after the item was hidden.
- **Files through our own server**: one slow telephone would hold a place there for as long as it takes.
- **Links that end after an hour**: then a hidden photograph could still be opened for an hour. Five minutes are
  what step 5H asks for.

## Consequences

- An address that somebody has got works until its five minutes are over, also if the item is hidden in the
  meantime. Nobody can take it back. The browser may keep the way to the storage for four minutes, so it never
  follows an address that has ended.
- Each picture on a page asks our server once. The answer is small and comes from one look at one row; how many of
  them a server bears is measured in 5H.
- A recording is longer than five minutes. It goes on only if the browser asks again at our address when it needs
  the next part. Whether every browser does so is tried with the first player (5.6); if one does not, the player
  has to ask for a new address itself.
- In the address of the storage stands the number of the file. It says nothing about whose it is.
- Google keeps what was deleted for seven days by itself (["soft
  delete"](https://docs.cloud.google.com/storage/docs/lifecycle)). Added to the 30 days that would be more than 35,
  so whoever makes the bucket switches it off or counts it in. `deploy/google/files.tf` switches it off.
- Not tried yet with the real storage at Google, because there is none ([ADR 0009](0009-hosting.md)). Its
  documentation knows such addresses, versions of a file, and the rule that ends them after some days.
