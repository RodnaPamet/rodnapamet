# 0037. How files are sent

- **Date:** 25 December 2026
- **Decided by:** session, step 5.2
- **Status:** accepted

## Situation

People will send photographs, scanned books and recordings from a phone in a village where the connection breaks. A
file can have 500 MB. Our servers have little memory and end when a new version comes, so a file must not pass
through them. And what arrives comes from strangers: until somebody has looked at it, it must not lie beside what
we show.

## Decision

- **A file goes straight to the storage, in parts of 8 MB.** The site only signs an address for each part. An
  address works for one part of one upload, for exactly the announced number of bytes, and for an hour. Whoever
  sends asks for at most ten at a time.
- **Files arrive in a bucket of their own** (`UPLOADS` in [settings.md](../settings.md)), with a key that opens
  nothing else. Nothing is ever shown from there. Step 5.3 moves what is in order to the originals.
- **To go on is to begin again.** A browser that comes back days later announces the same file for the same item.
  The site finds the upload by its fingerprint, asks the storage which parts are there, and answers with the
  numbers of the missing ones. The browser has nothing to remember, and another browser can finish what the first
  one began. The storage is the only one who says what has arrived: neither the browser nor our database is asked.
- **A fingerprint is announced before the first byte and checked after the last.** It is the SHA-256 of the SHA-256
  of each part, because a browser can compute it part by part while it reads, and one over the whole file only with
  the whole file in its memory. Step 5.3 computes the ordinary SHA-256 of the whole file as well.
- **The worker reads every file once and compares.** Nothing we were told counts: not the size and not the
  fingerprint. A file that differs is `refused` and leaves the storage at once; the same file can then be sent
  anew. If the worker has to end in the middle, the file stays `arrived` and the next worker begins with it.
- **What may be sent** is in `packages/domain/src/archive/file.ts`: which types, how large (a picture 50 MB, a PDF
  or a recording 500 MB), and how many for each kind of item. A film is recognised as one, so that people hear why
  we do not take it (D14 in the [roadmap](../roadmap/ROADMAP.md)). MB here is 1024 × 1024 bytes, and GB 1024 of
  those.
- **The name of a file stays with whoever sends it.** Names of files hold names of people, and we have no use for
  them.
- **What is announced counts at once** against the 20 GB of a member ([ADR 0014](0014-age-and-allowances.md)).
  Files of the same member are counted one after another, so two browsers cannot both get the last free place.
- **A member keeps at most 100 drafts.** The clean-up of the worker runs every hour. An upload to which nobody has
  come back for 14 days is given up, and so is a draft that nobody has touched for a year. It also removes from the
  storage whatever has no row in the database any more. So deleting a row is enough to delete a file, also when a
  whole profile goes, and the file is gone within two hours.

## Rejected

- **Files through our own server**: it would be busy for as long as the slowest phone, and each new version would
  break every upload that is on its way.
- **The protocol tus**, as a library or as a server beside ours: one more program to keep running, and in the end
  it does the same with the same storage.
- **Uploads of Google's own kind** (one address for a whole file): the storage could then not move to another
  company, and nobody could try it on their own computer.
- **A list of arrived parts in our database**: it can only be wrong. The storage knows.

## Consequences

- The browser sends up to three parts at the same time, and only one after the connection broke once. If no part
  arrives any more, it tries again eleven times within some four minutes, not counting the time in which the
  browser itself says that there is no connection. Then the page says so, and sending the same file again goes on
  where it ended.
- A connection that never lasts for one whole part, 8 MB, gets nowhere. The storage does not take smaller parts
  than 5 MB, so this would hardly be better with another size.
- No page uses the program before step 5.4. That it works in real browsers, together with the rules of the storage
  and of our own pages for other addresses, is proved there.
- What becomes of a file after it has arrived is in [ADR 0038](0038-what-happens-to-a-sent-file.md).
- A member hears two weeks before an old draft is given up ([ADR 0068](0068-notifications.md)).
- **Not tried yet with the real storage at Google**, because there is none ([ADR 0009](0009-hosting.md)). Its
  documentation says that uploads in parts work as with Amazon. Before the first member sends something
  `node apps/worker/src/main.ts storage` has to find nothing wrong there. Among other things it tries whether an
  address also refuses another number of bytes than the signed one. If that fails, the worker still finds the
  wrong size; only the space is used until then.
- The bucket needs a rule that lets the pages of the site send to it (CORS), and the site has to be built with its
  address: [settings](../settings.md). Both come with the set-up of the bucket.

## Google does not read one of Amazon's words (added on 2 January 2027)

The worker never writes over a file that is there: "only if there is none yet" goes along with every file that we
keep. Amazon reads that from `If-None-Match: *`. Google's storage answers such a request with 200 and writes over
the file, as [somebody has measured](https://github.com/ClickHouse/ClickHouse/issues/115266) on a real bucket. It
listens to `x-goog-if-generation-match: 0` instead. The checksum of what arrives belongs in `x-goog-content-sha256`
there; Amazon's word for it does not stand in
[Google's list](https://docs.cloud.google.com/storage/docs/xml-api/reference-headers). Google takes its own words
only in a request that is signed in its own way.

So a file is handed in with Google's words and signature when the address of the storage is
`storage.googleapis.com`, and with Amazon's everywhere else (`packages/core/src/s3-dialect.ts`). Everything else
that we ask, reading, listing, removing and uploads in parts, is the same in both, so the library of Amazon stays.
Google's own library was the other way. It would be a second one for the same work, and the storage that we test with
would no longer go through the code that runs at Google.

The signature is tested against values that were worked out separately, and the way through the library against our
test storage. Whether Google answers as it says is found out by the command above, before anybody sends a file.
