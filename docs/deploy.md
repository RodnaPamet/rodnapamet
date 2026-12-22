# Putting the site on a server

A server gets two images. `deploy/Dockerfile` builds both from this repository.

| Image    | What it does                                            | Started as                                                                                    |
| -------- | ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `site`   | Answers visitors on port 3000                           | itself                                                                                        |
| `worker` | Delivers events: letters, pictures, whatever takes long | itself                                                                                        |
| `worker` | Sets up the database, or brings its tables up to date   | `node packages/db/scripts/set-up.ts`, once before the new version of the other two is started |

[settings.md](settings.md) lists what each of them has to be told. The images contain no setting and no
secret, so staging and the real site can run the same ones.

**Try both before you send them anywhere.** `pnpm images:try` builds them, starts them with an empty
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
- Give both programs `SIGTERM` and 30 seconds to finish what they have begun. Google gives the site 10, which
  is enough for an answer.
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

What it does not have yet: a worker, storage for files and a way to send letters. Forms that send a letter
accept it, and it waits. There are no made-up people either, because no page shows anything from the database
that a visitor did not enter. The first step that adds such a page also adds them.
