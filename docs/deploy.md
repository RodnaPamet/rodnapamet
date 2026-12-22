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
- Give both programs `SIGTERM` and 30 seconds to finish what they have begun.
- Give them nothing more than they need. They run as the user `node` (1000), without special rights, on a
  file system that they cannot change. Only `/srv/apps/web/.next/cache` has to be writable: there the site
  keeps pictures in the sizes that visitors asked for, and it may be empty at every start.

## Which images they are built on

The images of Node and PostgreSQL are named with their digest, so that they cannot change unnoticed (rule
R19). Dependabot proposes newer ones every week.

A test site, which is one that has `STAGING_PASSWORD`, also shows the samples for new sections at `/obraztsi`.
The real site answers that they do not exist. On your own computer `pnpm dev` shows them.

There is no staging server yet. It comes with the second part of step 1.10, once the company is chosen
([ADR 0009](adr/0009-hosting.md)). There is nothing to fill it with either, because no page shows anything
from the database. The first step that adds such a page also adds made-up people and places for staging.
