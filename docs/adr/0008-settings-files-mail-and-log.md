# 0008. Settings are read once, and the log has no place for a text

- **Date:** 2026-12-22
- **Decided by:** session for step 1.8
- **Status:** accepted

## Situation

From here on the programs need more than a database: a storage for pictures and recordings, and a mail
server. Three things go wrong in most projects at this point. A server starts with a setting that is missing
or was meant for development, and somebody notices weeks later. Tests replace the storage with something
that behaves a little differently. And names and addresses end up in logs, where nobody can delete them.

## Decision

- **One place reads the settings, before anything else.** Each program asks only for what it uses, so the site
  has no password for mail. Whatever does not say `development` or `test` counts as a server and gets the strict
  rules, because forgetting `NODE_ENV` must not be the way to weaker ones.
- **Files, mail and the time are ports** in `packages/core`, each with a version for tests that works in
  memory. One list of tests runs against both, the real one with a real storage server and a real mail
  server. So a test that uses the memory can be believed.
- **A file is never replaced.** `put` refuses a name that exists, and the storage itself checks that, not a
  question asked before. Originals are what the whole archive is about.
- **A letter was sent, or refused, or an error is thrown.** Refused means only that this address does not
  exist. Everything else may work later, and the worker tries again.
- **The log has fields for ids, numbers and words of our own, and none for a text.** Each value is also looked
  at when it is written, and what does not look like its field is left out. The texts of errors are never
  written, because they quote what somebody typed; what remains is the kind of error and where it happened.
  On a server the same is done to whatever libraries print.
- **The storage for tests is Versity S3 Gateway,** version 1.12, built from its source by `go install`. It is
  open source (Apache-2.0), needs no container, and is used only for development and tests.

## Other options

- _MinIO for the tests._ Its open version is no longer maintained.
- _A pretend storage in JavaScript._ It would agree with our mistakes instead of finding them.
- _`pino` or another library for logs, with a list of fields to hide._ A list of what to hide misses the
  field that somebody adds tomorrow. A list of what is allowed does not.
- _`@t3-oss/env-nextjs` for settings._ Zod does the same in a few lines, also for the worker.

## Consequences

- `pnpm files:start` is needed for the tests, next to `pnpm db:start`. The first time it takes about a minute.
- An error in the log has no message. Whoever looks for the reason starts from the place in the code.
- Which company stores the files and which one sends the mail is open. Any that speaks S3 and SMTP will do;
  step 1.10 chooses.
