# 0038. What happens to a sent file

- **Date:** 25 December 2026
- **Decided by:** session, step 5.3
- **Status:** accepted

## Situation

What arrives comes from strangers. A file may be broken, may be something else than it says, or may be made to harm
whoever opens it. Most of the time it is a photograph of somebody's grandmother, sent by a person who will not come
back if we answer with silence. So every file has to end in a clear state, with a reason that a page can explain,
and also when the worker dies in the middle.

## Decision

- **The worker asks three questions, the cheapest first:** is it the file that was announced, down to the last
  byte; is it of the kind that it says it is; and does a virus scanner find something in it. The first "no" is the
  answer, and it is written down: `incomplete`, `wrong_type`, `film` or `harmful`. The names `broken`, `locked` and
  `too_large` are for the programs that will make smaller pictures and sound; they are in the list already, because
  the apps have to know every answer (R20).
- **What a file is, its first bytes say**, and neither its name nor the browser. A PNG that is called a JPEG is no
  mistake of anybody's: it stays, and we write down what it really is. A film is recognised, so that people hear
  why we do not take it.
- **A refused file leaves the storage at once.** Its row stays, with the reason, until the contributor sends
  another one or takes it out.
- **The scanner is ClamAV**, beside the worker and reachable only from there. Without a scanner a worker does not
  start as soon as files can arrive (`SCANNER_URL` in [settings.md](../settings.md)). If the scanner is asleep,
  files wait: no answer is never taken for "harmless".
- **ClamAV passes what is larger than its limits, without a word.** So its limits are as large as the largest file
  that can arrive (`deploy/scanner/clamd.conf`), and a test compares the two. `node apps/worker/src/main.ts
scanner` tells whether it is awake: it has to find the file with which everybody tries scanners.
- **An item is decided about as a whole, in one place** (`packages/core/src/archive/settle.ts`), whenever it has
  been sent and whenever one of its files has been looked at. One refused file: it goes back to the contributor as
  a draft. All in order: it waits for our team, or is published at once if nobody has to look at it ([ADR
  0035](0035-what-an-item-of-the-archive-is.md)). Otherwise it waits for the other files.
- **An item with a refused file cannot be sent again before that file is gone or replaced.** Otherwise a book could
  lose a page without anybody noticing.
- **The same file twice is refused before it is sent**, with the item that has it already: another one of the same
  member, or one that everybody can see. If somebody else has sent the same file and we have not published it, we
  say nothing: that would tell a stranger what a family has sent us. If that other item is published in the
  meantime, a person looks at the second one (`double`).
- **Dying loses nothing.** Every task can be done again, and only its last act changes something. A test kills the
  worker before and after each call that it makes to the database, the storage and the scanner, and compares the
  end with that of a worker that was left in peace.

## Rejected

- **Trusting the type that the browser names**: it looks only at the ending of the name.
- **A service that scans files over the internet**: photographs of families would go to one more company, and the
  largest file that such services take is smaller than a scanned book.
- **Scanning while the bytes are compared**, in one go: it saves one reading of the file, but then the scanner is
  busy with whatever anybody sends, also with what is no photograph at all.
- **Removing doubles later, by our team**: the contributor would have waited an hour for a file that we have.

## Consequences

- With its signatures ClamAV needs 3 GB of memory at the least, says its
  [manual](https://docs.clamav.net/manual/Installing/Docker.html). That is more than the site and the worker
  together, and has to be paid for once the worker runs on a server ([ADR 0009](0009-hosting.md)). While it loads
  new signatures, once a day, files wait for some seconds, because loading them beside the old ones would need
  twice as much.
- **A scanner whose signatures are old finds less and does not say so.** Our image looks for new ones every two hours and does not start without any ([ADR 0076](0076-worker-and-files-at-google.md)). An alarm belongs to it (6.2).
- It looks into at most 2 GB of what is packed inside a file, and for four minutes. What lies beyond that passes.
  What the pages of the site show are copies that we make ourselves, and nothing of what is packed inside a file
  comes along.
- `ready` means that a file may stay and that its copies are there ([ADR 0039](0039-copies-for-the-pages.md)). It has
  left the bucket of arrivals by then ([ADR 0040](0040-originals-and-links.md)).
- The contributor learns of a refused file on the page of their item and in a letter
  ([ADR 0068](0068-notifications.md)).
