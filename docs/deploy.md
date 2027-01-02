# Putting the site on a server

A server gets three images. `deploy/Dockerfile` builds them from this repository.

| Image     | What it does                                            | Started as                                                                                 |
| --------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `site`    | Answers visitors on port 3000                           | itself                                                                                     |
| `worker`  | Delivers events: letters, pictures, whatever takes long | itself                                                                                     |
| `worker`  | Sets up the database, or brings its tables up to date   | `node packages/db/scripts/set-up.ts`, once before the new version of the others is started |
| `scanner` | Looks for harmful files, for the worker alone           | itself                                                                                     |

[settings.md](settings.md) lists what each of them has to be told. The images contain no secret. The worker and the scanner have the same ones everywhere. The site has one of its own for each address: the pages are built with the places that files go to and come from.

**Try them before you send them anywhere.** `pnpm images:try` builds them, starts them with an empty
database, asks for a few pages and stops them again. It needs Docker and takes a few minutes the first
time. Every pull request does the same.

**The version** says when the last change was made (UTC) and which one it is, for example
`2026-12-22.0120.8fc1f4c`. The images are named after it, `/api/v1/health` answers it, and a test site shows
it at the bottom of every page.

## What a server has to do

- Run set-up first. If it fails, keep the old version running: tables are only ever added to (rule R17), so
  the old version works with the new tables.
- Send visitors to a new `site` only once `/api/v1/ready` answers 200. `/api/v1/health` only says that the
  program is alive.
- Give the programs `SIGTERM` and 30 seconds to finish what they have begun. Google gives them 10. That is enough for an answer of the site, and what the worker does not finish it begins again.
- Give the scanner 3 GB of memory and a way to fetch its signatures from `database.clamav.net`. It is there for the worker alone: everybody who reaches it could stop it.
- Give them nothing more than they need. They run as the user `node` (1000), without special rights, on a
  file system that they cannot change. Only `/srv/apps/web/.next/cache` has to be writable: there the site
  keeps pictures in the sizes that visitors asked for, and it may be empty at every start. At Google all of
  it can be written to, but only in memory, and it is gone when the program stops.

## Which images they are built on

The images of Node and PostgreSQL are named with their digest, so that they cannot change unnoticed (rule
R19). Dependabot proposes newer ones every week.

A test site, which is one that has `STAGING_PASSWORD`, also shows the samples for new sections at `/obraztsi`.
The real site answers that they do not exist. On your own computer `pnpm dev` shows them.

## The test site

It runs at Google Cloud in Belgium ([ADR 0009](adr/0009-hosting.md)) and shows the last merge. `deploy/google`
describes it. Only made-up people may ever be in it.

**Make it.** This needs an owner with a Google account that can pay, and costs about 12 dollars a month.

1. Open [Cloud Shell](https://shell.cloud.google.com), a terminal in the browser where Google already knows
   you, and paste:

   ```
   git clone https://github.com/RodnaPamet/rodnapamet && rodnapamet/deploy/google/up.sh rodnapamet-test
   ```

   The last word is the name of the project. If somebody in the world already has it, choose another one.

2. Answer its questions with `yes`. Before it makes anything it shows a list. It takes about 15 minutes, most
   of them for the database.
3. At the end it shows a name and a value. Save them on the page of GitHub that it names, and press "Run
   workflow" on the other one. A quarter of an hour later the site is there.

**Look at it.** The browser asks for a name, which may be anything, and for a password, which
`gcloud secrets versions access latest --secret=STAGING_PASSWORD --project=rodnapamet-test` shows to an owner
of the project.

**Every merge** goes there by itself (`.github/workflows/staging.yml`). GitHub has no key for that: Google
recognises this one workflow on `main`, and lets it bring new images and start them, nothing else. By hand it
is `deploy/google/deploy.sh rodnapamet-test`.

**Change it.** After a change in `deploy/google` an owner runs `up.sh` again, with the newest `main`. GitHub
can not do that, on purpose. What OpenTofu knows about the site is in a private bucket of the same project. No
password is in it.

**Remove it** with everything in it: `gcloud projects delete rodnapamet-test`. For 30 days Google can bring it
back.

**Give it a worker.** Without one nobody gets a letter, and what members send is not looked at. The worker
needs a mailbox to send from, and any will do that lets programs send. Once the site is there, an owner runs in
Cloud Shell, and answers its questions:

```
rodnapamet/deploy/google/letters.sh rodnapamet-test
```

The worker sleeps at first. `deploy/google/worker.sh rodnapamet-test on` wakes it, and `off` sends it to sleep
again. Awake it costs about eleven cents an hour, which is 80 dollars a month, so wake it for a trial only. What
came in meanwhile waits for it ([ADR 0076](adr/0076-worker-and-files-at-google.md)).

**Change a key to the files** that somebody may have seen: `deploy/google/key.sh rodnapamet-test uploads new`,
and the same with `files` and `downloads`. Then start the next deployment, and delete the old key under "Cloud
Storage", "Settings", "Interoperability".

There are no made-up people in it yet. Whoever tries something takes a made-up name, and an address that
they can read.
