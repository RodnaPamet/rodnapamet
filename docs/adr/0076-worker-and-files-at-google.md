# 0076. The worker, the files and the virus scanner at Google

- **Date:** 2 January 2027
- **Decided by:** session, step 6.1
- **Status:** accepted

## Situation

The test site showed pages and had a database. It had no worker and no storage for files ([ADR
0009](0009-hosting.md)), so nobody could try on a real server what phase 5 built: sending a photograph, recording
an interview, getting a letter. Two questions for Google's storage were open ([ADR
0037](0037-how-files-are-sent.md)), and so was whether the programs that open strangers' files can be locked in
there ([ADR 0039](0039-copies-for-the-pages.md)).

## Decision

**The worker runs in a worker pool of Cloud Run,** which is a program without an address: it asks for work, and
nobody can call it. The virus scanner runs beside it, and the two share one address that leads nowhere else.

**It sleeps until somebody wakes it.** Awake, the worker and the scanner together cost about eleven cents an hour,
or 80 dollars a month, and the rest of the test site 12. `worker.sh … on` wakes them for a trial, `off` sends them
to sleep again. What came in meanwhile waits in the database and in the storage. The real site will have a worker
that is always awake.

**`letters.sh` comes before the worker,** because a worker without a way to send letters does not start. On the
test site any mailbox will do that lets programs send. That leaves the choice of a company for the real site open.

**The scanner is a third image of ours:** ClamAV as it is published, with our limits and with a start of our own.
It fetches the signatures before it answers, and ends if it can not. A scanner that knows nothing would call every
file harmless. After that it looks for news every two hours. We tried it with the real signatures, 3.6 million of
them: it answers after half a minute, uses 1 GB of memory, and 1.1 GB while it looks at a file of 100 MB. It gets 3
GB, as its makers ask.

**Two places for files and three keys.** What members send arrives in `uploads`, where everything ends after 30
days. What has been looked at goes to `files`. One key belongs to each way of using them: sending to the first,
keeping in the second, and showing what lies in the second. The last one can only read, and can not ask for a list
of names. Nobody can open a file without an address that we have signed.

**OpenTofu never sees these keys.** Google shows each of them once. `key.sh` takes it and puts it into the store
for secrets, so that it does not stand in what OpenTofu remembers.

**Nothing stays longer than our pages promise.** Google keeps deleted files for a week unless it is told not to. We
told it not to. What is deleted in `files` stays for 30 days, as [ADR 0040](0040-originals-and-links.md) says.

**After every deployment a trial runs at Google itself:** whether the storage does what we rely on (`… storage`)
and whether the programs that open files are locked in (`… converters`). If not, the deployment ends with an error
on GitHub.

## Rejected

- _A service of Cloud Run instead of a worker pool._ It has to answer at an address, and the worker has nothing to
  answer.
- _A virtual machine for both._ It may cost less once the worker is always awake, but its operating system, its
  updates and its restarts would be ours to look after.
- _Signatures inside the image._ They are old after a day, and the scanner would not notice that it can not get new
  ones.
- _Google's own library for files, which needs no keys._ The programs would know that they run at Google, and
  moving to another company would be harder.

## Consequences

- **The image of the site now belongs to one site.** The addresses of the two places become part of the pages when
  they are built, so the real site gets an image of its own, built from the same code. The worker and the scanner
  have the same one everywhere.
- Google gives the worker 10 seconds to finish, and we asked for 30. If it ends in the middle of something, nobody
  renews its hold on that event, and a minute later the event is there for the next one. Every event can be handled
  twice without harm, and there is a test for each.
- The first deployment with a worker answers the open questions. If the programs can not be locked in at Google, no
  stranger's file may be opened there, and the worker needs another place.
- Old signatures make no noise. An alarm for that belongs to step 6.2.
- `key.sh … new` makes a new key and leaves the old one. Whoever changes a key because somebody has seen it also
  deletes the old one.
- The test site still has no photographs and films of the home page. They come from today's server.

## Sources

[Worker pools](https://docs.cloud.google.com/run/docs/deploy-worker-pools), [their
disks](https://docs.cloud.google.com/run/docs/configuring/workerpools/ephemeral-disk),
[prices](https://cloud.google.com/run/pricing) and [how a program is
stopped](https://docs.cloud.google.com/run/docs/container-contract), read on 2 January 2027.
